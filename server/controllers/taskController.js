const { pool, withTransaction } = require("../config/db");
const { HttpError } = require("../utils/httpError");
const { logActivity, readActivity } = require("../services/activity");
const { notify } = require("../services/notifications");
const { emitToProject } = require("../services/realtime");
const {
	fetchIssues,
	actorName,
	assertReferences,
	nextPosition,
	positionBetween,
	updateRow,
	recordChanges,
} = require("../services/issues");

const lockProject = (db, projectId) =>
	db.query("SELECT 1 FROM public.projects WHERE id = $1 FOR UPDATE", [projectId]);

const actorFor = async (req) => ({
	id: req.user.userId,
	name: await actorName(pool, req.user.userId),
});

/** Send the refreshed issue to everyone after one of its children changes. */
const broadcastIssue = async (taskId) => {
	const [issue] = await fetchIssues(pool, [taskId]);
	if (issue) emitToProject(issue.project_id, "issues:updated", { issues: [issue] });
	return issue;
};

exports.getTaskById = async (req, res) => {
	const { taskId } = req.params;
	const query = (sql) => pool.query(sql, [taskId]).then((r) => r.rows);

	const [[issue], [creator], subtasks, comments, blocks, blockedBy, attachments, commits] =
		await Promise.all([
			fetchIssues(pool, [taskId]),
			query(`SELECT u.name FROM public.tasks t JOIN public.users u ON u.id = t.created_by WHERE t.id = $1`),
			query(`SELECT * FROM public.subtasks WHERE task_id = $1 ORDER BY position, created_at`),
			query(`SELECT c.*, u.name AS author_name, u.avatar_url AS author_avatar
				FROM public.comments c LEFT JOIN public.users u ON u.id = c.author_id
				WHERE c.task_id = $1 ORDER BY c.created_at`),
			query(`SELECT d.id, t.id AS task_id, t.task_key, t.title, t.status
				FROM public.task_dependencies d JOIN public.tasks t ON t.id = d.depends_on_task_id
				WHERE d.task_id = $1 ORDER BY d.created_at`),
			query(`SELECT d.id, t.id AS task_id, t.task_key, t.title, t.status
				FROM public.task_dependencies d JOIN public.tasks t ON t.id = d.task_id
				WHERE d.depends_on_task_id = $1 ORDER BY d.created_at`),
			query(`SELECT a.id, a.file_name, a.file_size, a.mime_type, a.created_at, a.uploaded_by, u.name AS uploader_name
				FROM public.task_attachments a LEFT JOIN public.users u ON u.id = a.uploaded_by
				WHERE a.task_id = $1 ORDER BY a.created_at DESC`),
			query(`SELECT * FROM public.task_git_commits WHERE task_id = $1 ORDER BY created_at DESC`),
		]);

	res.json({
		...issue,
		creator_name: creator?.name || null,
		subtasks,
		comments,
		blocks,
		blockedBy,
		attachments,
		gitCommits: commits,
	});
};

exports.getTaskActivity = async (req, res) => {
	res.json(
		await readActivity({ projectId: req.projectId, taskId: req.params.taskId, limit: 100 }),
	);
};

const insertIssue = async (db, projectId, actorId, { id, ...body }) => {
	// Incrementing the counter locks the project row, so keys are never reused.
	const { rows: project } = await db.query(
		"UPDATE public.projects SET issue_counter = issue_counter + 1 WHERE id = $1 RETURNING key, issue_counter",
		[projectId],
	);
	const status = body.sprint_id && body.status === "backlog" ? "todo" : body.status;
	const { rows } = await db.query(
		`INSERT INTO public.tasks
			(id, project_id, task_key, type, title, description, status, priority, assigned_to, created_by,
			 sprint_id, story_points, due_date, tags, position, started_at, completed_at)
		 VALUES (COALESCE($15::UUID, gen_random_uuid()), $1, $2, $3, $4, $5, $6::TEXT, $7, $8, $9, $10, $11, $12, $13, $14,
			CASE WHEN $6::TEXT IN ('inprogress', 'inreview') THEN NOW() END,
			CASE WHEN $6::TEXT = 'done' THEN NOW() END)
		 RETURNING id`,
		[
			projectId,
			`${project[0].key}-${project[0].issue_counter}`,
			body.type,
			body.title,
			body.description,
			status,
			body.priority,
			body.assigned_to,
			actorId,
			body.sprint_id,
			body.story_points,
			body.due_date,
			body.tags,
			await nextPosition(db, projectId),
			id ?? null,
		],
	);
	return rows[0].id;
};

exports.createTicket = async (req, res) => {
	const { projectId } = req;
	const { projectId: _ignored, ...body } = req.body;
	const actor = await actorFor(req);

	const { issue, created } = await withTransaction(async (db) => {
		await lockProject(db, projectId);
		// The browser picks the id, so sending the same create again (a retry on a
		// bad connection, a double click) returns the first one instead of a copy.
		if (body.id) {
			const [existing] = await fetchIssues(db, [body.id]);
			if (existing?.project_id === projectId) return { issue: existing, created: false };
		}
		await assertReferences(db, projectId, body);
		const [issue] = await fetchIssues(db, [await insertIssue(db, projectId, actor.id, body)]);
		await logActivity(db, {
			projectId,
			taskId: issue.id,
			userId: actor.id,
			userName: actor.name,
			action: "TASK_CREATED",
			message: `created ${issue.task_key} "${issue.title}"`,
		});
		await notify(db, {
			userIds: [issue.assigned_to],
			actorId: actor.id,
			projectId,
			taskId: issue.id,
			type: "assignment",
			title: issue.title,
			message: `${actor.name} assigned you ${issue.task_key}`,
		});
		return { issue, created: true };
	});

	if (created) emitToProject(projectId, "issues:updated", { issues: [issue] });
	res.status(created ? 201 : 200).json(issue);
};

/**
 * Create many issues at once, for moving in from another tracker. People are
 * matched by email or name; anyone unknown leaves the issue unassigned and is
 * reported back rather than failing the import.
 */
exports.importIssues = async (req, res) => {
	const { projectId } = req;
	const actor = await actorFor(req);

	const { ids, unmatched } = await withTransaction(async (db) => {
		await lockProject(db, projectId);
		const { rows: members } = await db.query(
			`SELECT u.id, LOWER(u.name) AS name, LOWER(u.email) AS email
			 FROM public.projects_members pm JOIN public.users u ON u.id = pm.user_id WHERE pm.project_id = $1`,
			[projectId],
		);
		const people = new Map(members.flatMap((m) => [[m.name, m.id], [m.email, m.id]]));
		const unmatched = new Set();
		const ids = [];
		for (const { assignee, ...fields } of req.body.issues) {
			const person = people.get(assignee.toLowerCase()) || null;
			if (assignee && !person) unmatched.add(assignee);
			ids.push(
				await insertIssue(db, projectId, actor.id, { ...fields, assigned_to: person, sprint_id: null }),
			);
		}
		await logActivity(db, {
			projectId,
			userId: actor.id,
			userName: actor.name,
			action: "TASK_CREATED",
			message: `imported ${ids.length} issues`,
		});
		return { ids, unmatched: [...unmatched] };
	});

	emitToProject(projectId, "issues:refresh");
	res.status(201).json({ created: ids.length, unmatched });
};

/** Apply one patch to several issues of a project, all or nothing. */
const patchIssues = async (req, ids, patch, { base, neighbours } = {}) => {
	const { projectId } = req;
	const actor = await actorFor(req);

	let respaced = false;
	const after = await withTransaction(async (db) => {
		await lockProject(db, projectId);
		await assertReferences(db, projectId, patch);
		const before = (await fetchIssues(db, ids)).filter((i) => i.project_id === projectId);
		if (before.length !== new Set(ids).size) throw new HttpError(404, "Issue not found");

		// Long text carries what it was edited from. If someone else has changed it
		// since, say so instead of silently discarding their version.
		if (base !== undefined && (before[0].description || "") !== base) {
			throw new HttpError(409, "Someone else edited this description while you were writing");
		}
		if (neighbours?.afterId || neighbours?.beforeId) {
			const slot = await positionBetween(db, { projectId, taskId: ids[0], ...neighbours });
			patch.position = slot.position;
			respaced = slot.respaced;
		}
		for (const issue of before) await updateRow(db, issue, patch);
		const after = await fetchIssues(db, ids);
		await recordChanges(db, { projectId, before, after, actor });
		return after;
	});

	emitToProject(projectId, "issues:updated", { issues: after });
	if (respaced) emitToProject(projectId, "issues:refresh");
	return after;
};

exports.updateTicket = async (req, res) => {
	const { base_description: base, ...patch } = req.body;
	const [issue] = await patchIssues(req, [req.params.taskId], patch, { base });
	res.json(issue);
};

exports.bulkUpdate = async (req, res) => {
	res.json(await patchIssues(req, req.body.ids, req.body.patch));
};

/**
 * Drop an issue somewhere: optionally into another status or sprint, and next to
 * a neighbour. Dropping into an empty list sends no neighbour and keeps its rank.
 */
exports.moveTask = async (req, res) => {
	const { afterId, beforeId, ...patch } = req.body;
	const [issue] = await patchIssues(req, [req.params.taskId], patch, { neighbours: { afterId, beforeId } });
	res.json(issue);
};

const removeIssues = async (req, ids) => {
	const { projectId } = req;
	const actor = await actorFor(req);
	const removed = await withTransaction(async (db) => {
		const { rows } = await db.query(
			"DELETE FROM public.tasks WHERE id = ANY($1::UUID[]) AND project_id = $2 RETURNING id, task_key, title",
			[ids, projectId],
		);
		for (const issue of rows) {
			await logActivity(db, {
				projectId,
				taskId: issue.id,
				userId: actor.id,
				userName: actor.name,
				action: "TASK_DELETED",
				message: `deleted ${issue.task_key} "${issue.title}"`,
			});
		}
		return rows.map((r) => r.id);
	});
	emitToProject(projectId, "issues:removed", { ids: removed });
	return removed;
};

exports.deleteTicket = async (req, res) => {
	res.json({ ids: await removeIssues(req, [req.params.taskId]) });
};

exports.bulkDelete = async (req, res) => {
	res.json({ ids: await removeIssues(req, req.body.ids) });
};

// Comments -------------------------------------------------------------------

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Members named with @First or @Full Name, matching whole names only. */
const findMentions = (body, members) =>
	members
		.filter(({ name }) =>
			[name, name.split(" ")[0]].some((n) =>
				new RegExp(`(^|[^\\p{L}\\p{N}])@${escapeRegex(n)}(?![\\p{L}\\p{N}])`, "iu").test(body),
			),
		)
		.map((m) => m.id);

exports.addComment = async (req, res) => {
	const { projectId } = req;
	const { taskId } = req.params;
	const { body } = req.body;
	const actor = await actorFor(req);

	const comment = await withTransaction(async (db) => {
		const { rows } = await db.query(
			`WITH c AS (
				INSERT INTO public.comments (task_id, author_id, body) VALUES ($1, $2, $3) RETURNING *
			 ) SELECT c.*, u.name AS author_name, u.avatar_url AS author_avatar
			 FROM c JOIN public.users u ON u.id = c.author_id`,
			[taskId, actor.id, body],
		);
		const [issue] = await fetchIssues(db, [taskId]);
		const { rows: members } = await db.query(
			`SELECT u.id, u.name FROM public.projects_members pm JOIN public.users u ON u.id = pm.user_id
			 WHERE pm.project_id = $1`,
			[projectId],
		);
		const mentioned = findMentions(body, members);
		const preview = body.length > 140 ? `${body.slice(0, 140)}…` : body;
		const base = { actorId: actor.id, projectId, taskId, title: issue.title };
		await notify(db, {
			...base,
			userIds: mentioned,
			type: "mention",
			message: `${actor.name} mentioned you in ${issue.task_key}: ${preview}`,
		});
		await notify(db, {
			...base,
			userIds: [issue.assigned_to, issue.created_by].filter((id) => !mentioned.includes(id)),
			type: "comment",
			message: `${actor.name} commented on ${issue.task_key}: ${preview}`,
		});
		await logActivity(db, {
			projectId,
			taskId,
			userId: actor.id,
			userName: actor.name,
			action: "COMMENT_ADDED",
			message: `commented on ${issue.task_key}`,
		});
		return rows[0];
	});

	await broadcastIssue(taskId);
	emitToProject(projectId, "issue:detail", { taskId });
	res.status(201).json(comment);
};

exports.updateComment = async (req, res) => {
	const { taskId, commentId } = req.params;
	const { rows } = await pool.query(
		`UPDATE public.comments SET body = $1, edited_at = NOW()
		 WHERE id = $2 AND task_id = $3 AND author_id = $4 RETURNING *`,
		[req.body.body, commentId, taskId, req.user.userId],
	);
	if (!rows[0]) throw new HttpError(403, "You can only edit your own comments");
	emitToProject(req.projectId, "issue:detail", { taskId });
	res.json(rows[0]);
};

exports.deleteComment = async (req, res) => {
	const { taskId, commentId } = req.params;
	const canModerate = ["owner", "admin"].includes(req.projectRole);
	const { rowCount } = await pool.query(
		"DELETE FROM public.comments WHERE id = $1 AND task_id = $2 AND (author_id = $3 OR $4)",
		[commentId, taskId, req.user.userId, canModerate],
	);
	if (!rowCount) throw new HttpError(403, "You can only delete your own comments");
	await broadcastIssue(taskId);
	emitToProject(req.projectId, "issue:detail", { taskId });
	res.json({ id: commentId });
};

// Subtasks -------------------------------------------------------------------

const subtaskChanged = async (req) => {
	await broadcastIssue(req.params.taskId);
	emitToProject(req.projectId, "issue:detail", { taskId: req.params.taskId });
};

exports.addSubtask = async (req, res) => {
	const { rows } = await pool.query(
		`INSERT INTO public.subtasks (task_id, title, position)
		 VALUES ($1, $2, (SELECT COALESCE(MAX(position), -1) + 1 FROM public.subtasks WHERE task_id = $1))
		 RETURNING *`,
		[req.params.taskId, req.body.title],
	);
	await subtaskChanged(req);
	res.status(201).json(rows[0]);
};

exports.updateSubtask = async (req, res) => {
	const { taskId, subtaskId } = req.params;
	const { title = null, is_completed = null } = req.body;
	const { rows } = await pool.query(
		`UPDATE public.subtasks
		 SET title = COALESCE($1, title), is_completed = COALESCE($2, is_completed)
		 WHERE id = $3 AND task_id = $4 RETURNING *`,
		[title, is_completed, subtaskId, taskId],
	);
	if (!rows[0]) throw new HttpError(404, "Subtask not found");
	await subtaskChanged(req);
	res.json(rows[0]);
};

exports.deleteSubtask = async (req, res) => {
	const { taskId, subtaskId } = req.params;
	await pool.query("DELETE FROM public.subtasks WHERE id = $1 AND task_id = $2", [subtaskId, taskId]);
	await subtaskChanged(req);
	res.json({ id: subtaskId });
};

// Dependencies ---------------------------------------------------------------

/** Would "blocker blocks blocked" close a loop? One query, however deep the graph. */
const wouldCycle = async (db, blockerId, blockedId) => {
	const { rowCount } = await db.query(
		`WITH RECURSIVE downstream(id) AS (
			SELECT $1::UUID
			UNION
			SELECT d.depends_on_task_id
			FROM public.task_dependencies d JOIN downstream ON d.task_id = downstream.id
		 ) SELECT 1 FROM downstream WHERE id = $2`,
		[blockedId, blockerId],
	);
	return rowCount > 0;
};

exports.addDependency = async (req, res) => {
	const { projectId } = req;
	const { taskId } = req.params;
	const { dependsOnTaskId: otherId, dependencyType } = req.body;
	if (taskId === otherId) throw new HttpError(400, "An issue cannot block itself");

	const [blocker, blocked] = dependencyType === "blocks" ? [taskId, otherId] : [otherId, taskId];

	const link = await withTransaction(async (db) => {
		await lockProject(db, projectId);
		const { rowCount } = await db.query(
			"SELECT 1 FROM public.tasks WHERE id = $1 AND project_id = $2",
			[otherId, projectId],
		);
		if (!rowCount) throw new HttpError(404, "That issue is not in this project");
		if (await wouldCycle(db, blocker, blocked)) {
			throw new HttpError(400, "That would create a circular dependency between these issues");
		}
		const { rows } = await db.query(
			`INSERT INTO public.task_dependencies (task_id, depends_on_task_id, dependency_type)
			 VALUES ($1, $2, 'blocks')
			 ON CONFLICT (task_id, depends_on_task_id, dependency_type)
			 DO UPDATE SET dependency_type = 'blocks' RETURNING id`,
			[blocker, blocked],
		);
		return rows[0];
	});

	await broadcastIssue(blocked);
	for (const id of [blocker, blocked]) emitToProject(projectId, "issue:detail", { taskId: id });
	res.status(201).json(link);
};

exports.removeDependency = async (req, res) => {
	const { taskId, dependencyId } = req.params;
	const { rows } = await pool.query(
		`DELETE FROM public.task_dependencies
		 WHERE id = $1 AND (task_id = $2 OR depends_on_task_id = $2)
		 RETURNING task_id, depends_on_task_id`,
		[dependencyId, taskId],
	);
	if (!rows[0]) throw new HttpError(404, "Link not found");
	await broadcastIssue(rows[0].depends_on_task_id);
	for (const id of Object.values(rows[0])) emitToProject(req.projectId, "issue:detail", { taskId: id });
	res.json({ id: dependencyId });
};
