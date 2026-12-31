const { HttpError } = require("../utils/httpError");
const { logActivity } = require("./activity");
const { notify } = require("./notifications");

const STATUSES = ["backlog", "todo", "inprogress", "inreview", "done"];
const PRIORITIES = ["urgent", "high", "medium", "low"];
const TYPES = ["task", "story", "bug"];

const STATUS_LABEL = {
	backlog: "Backlog",
	todo: "To do",
	inprogress: "In progress",
	inreview: "In review",
	done: "Done",
};

const POSITION_GAP = 1024;

/** Every issue the API returns has this shape, wherever it comes from. */
const ISSUE_SELECT = `
	SELECT
		t.id, t.project_id, t.task_key, t.type, t.title, t.description, t.status, t.priority,
		t.assigned_to, t.created_by, t.sprint_id, t.story_points, t.due_date, t.tags, t.position,
		t.started_at, t.completed_at, t.created_at, t.updated_at,
		a.name AS assignee_name, a.avatar_url AS assignee_avatar,
		(SELECT COUNT(*)::INT FROM public.subtasks st WHERE st.task_id = t.id) AS total_subtasks,
		(SELECT COUNT(*)::INT FROM public.subtasks st WHERE st.task_id = t.id AND st.is_completed) AS completed_subtasks,
		(SELECT COUNT(*)::INT FROM public.comments c WHERE c.task_id = t.id) AS comments_count,
		(SELECT COUNT(*)::INT FROM public.task_dependencies d
			JOIN public.tasks b ON b.id = d.task_id
			WHERE d.depends_on_task_id = t.id AND b.status <> 'done') AS open_blockers
	FROM public.tasks t
	LEFT JOIN public.users a ON a.id = t.assigned_to`;

const fetchIssues = async (db, ids) =>
	(await db.query(`${ISSUE_SELECT} WHERE t.id = ANY($1::UUID[]) ORDER BY t.position`, [ids])).rows;

const actorName = async (db, userId) =>
	(await db.query("SELECT name FROM public.users WHERE id = $1", [userId])).rows[0]?.name ||
	"Someone";

/** An assignee must belong to the project, and a sprint must be open and in it. */
const assertReferences = async (db, projectId, { assigned_to, sprint_id }) => {
	if (assigned_to) {
		const { rowCount } = await db.query(
			"SELECT 1 FROM public.projects_members WHERE project_id = $1 AND user_id = $2",
			[projectId, assigned_to],
		);
		if (!rowCount) throw new HttpError(400, "That person is not a member of this project");
	}
	if (sprint_id) {
		const { rows } = await db.query(
			"SELECT status FROM public.sprints WHERE id = $1 AND project_id = $2",
			[sprint_id, projectId],
		);
		if (!rows[0]) throw new HttpError(400, "That sprint is not in this project");
		if (rows[0].status === "completed") {
			throw new HttpError(400, "That sprint is already completed");
		}
	}
};

const nextPosition = async (db, projectId) =>
	(
		await db.query(
			"SELECT COALESCE(MAX(position), 0) + $2::FLOAT8 AS position FROM public.tasks WHERE project_id = $1",
			[projectId, POSITION_GAP],
		)
	).rows[0].position;

/**
 * Work out the rank for an issue dropped next to others. Callers hold a lock on
 * the project row, so two people dragging at once cannot pick the same slot.
 * `respaced` means every rank in the project changed, not just this one.
 */
const positionBetween = async (db, { projectId, taskId, afterId, beforeId }) => {
	const find = async () => {
		const anchorId = afterId || beforeId;
		const { rows } = await db.query(
			"SELECT position FROM public.tasks WHERE id = $1 AND project_id = $2",
			[anchorId, projectId],
		);
		if (!rows[0]) throw new HttpError(409, "The board changed while you were dragging. Try again.");
		const anchor = rows[0].position;
		const { rows: near } = await db.query(
			afterId
				? "SELECT MIN(position) AS p FROM public.tasks WHERE project_id = $1 AND position > $2 AND id <> $3"
				: "SELECT MAX(position) AS p FROM public.tasks WHERE project_id = $1 AND position < $2 AND id <> $3",
			[projectId, anchor, taskId],
		);
		const other = near[0].p ?? anchor + (afterId ? 2 : -2) * POSITION_GAP;
		return { position: (anchor + other) / 2, gap: Math.abs(anchor - other) };
	};

	let slot = await find();
	const respaced = slot.gap < 0.001;
	if (respaced) {
		await db.query(
			`UPDATE public.tasks t SET position = r.n * $2::FLOAT8
			 FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY position, created_at DESC) AS n
				FROM public.tasks WHERE project_id = $1) r
			 WHERE t.id = r.id`,
			[projectId, POSITION_GAP],
		);
		slot = await find();
	}
	return { position: slot.position, respaced };
};

const EDITABLE = [
	"title",
	"description",
	"status",
	"priority",
	"type",
	"assigned_to",
	"sprint_id",
	"story_points",
	"due_date",
	"tags",
	"position",
];

/**
 * The single place an issue row changes, so the timestamps the reports rely on
 * are right whether the change came from the board, a bulk edit or a commit.
 */
const updateRow = async (db, prev, patch) => {
	const next = { ...patch };
	// Planning a backlog issue into a sprint means it is ready to be picked up.
	if (next.sprint_id && (next.status || prev.status) === "backlog") next.status = "todo";
	// Likewise, sending one back to the backlog takes it out of its sprint.
	else if (next.status === "backlog") next.sprint_id = null;

	const sets = [];
	const values = [];
	for (const field of EDITABLE) {
		if (next[field] === undefined) continue;
		values.push(next[field]);
		sets.push(`${field} = $${values.length}`);
	}
	if (sets.length === 0) return;

	if (next.status && next.status !== prev.status) {
		sets.push(next.status === "done" ? "completed_at = NOW()" : "completed_at = NULL");
		if (["inprogress", "inreview"].includes(next.status)) {
			sets.push("started_at = COALESCE(started_at, NOW())");
		}
	}

	// Browsers drop updates older than what they show, so this has to follow commit
	// order. NOW() is when the transaction began, before it waited for the lock.
	values.push(prev.id);
	await db.query(
		`UPDATE public.tasks SET ${sets.join(", ")}, updated_at = clock_timestamp() WHERE id = $${values.length}`,
		values,
	);
};

/** Turn a before/after pair into history lines. */
const describeChanges = (prev, next, sprintNames = {}) => {
	const k = next.task_key;
	const changes = [];
	const add = (action, field, message) =>
		changes.push({ action, message, oldValue: { [field]: prev[field] }, newValue: { [field]: next[field] } });

	if (prev.status !== next.status) {
		add(
			"STATUS_CHANGE",
			"status",
			`moved ${k} from ${STATUS_LABEL[prev.status]} to ${STATUS_LABEL[next.status]}`,
		);
	}
	if (prev.assigned_to !== next.assigned_to) {
		add(
			"ASSIGNMENT_CHANGE",
			"assigned_to",
			next.assigned_to ? `assigned ${k} to ${next.assignee_name}` : `unassigned ${k}`,
		);
	}
	if (prev.priority !== next.priority) {
		add("PRIORITY_CHANGE", "priority", `set ${k} to ${next.priority} priority`);
	}
	if (prev.sprint_id !== next.sprint_id) {
		add(
			"TASK_UPDATED",
			"sprint_id",
			next.sprint_id
				? `added ${k} to ${sprintNames[next.sprint_id] || "a sprint"}`
				: `moved ${k} out of its sprint`,
		);
	}
	if (prev.title !== next.title) add("TASK_UPDATED", "title", `renamed ${k} to "${next.title}"`);
	if ((prev.description || "") !== (next.description || "")) {
		add("TASK_UPDATED", "description", `edited the description of ${k}`);
	}
	if (prev.type !== next.type) add("TASK_UPDATED", "type", `changed ${k} to a ${next.type}`);
	if (prev.story_points !== next.story_points) {
		add("TASK_UPDATED", "story_points", `estimated ${k} at ${next.story_points} points`);
	}
	if (prev.due_date !== next.due_date) {
		add(
			"TASK_UPDATED",
			"due_date",
			next.due_date ? `set ${k} due ${next.due_date}` : `cleared the due date on ${k}`,
		);
	}
	if (String(prev.tags) !== String(next.tags)) {
		add("TASK_UPDATED", "tags", `changed the labels on ${k}`);
	}
	return changes;
};

/** Queue history and notifications for changed issues, inside the change's transaction. */
const recordChanges = async (db, { projectId, before, after, actor }) => {
	const prevById = new Map(before.map((i) => [i.id, i]));
	const sprintIds = [...new Set(after.map((i) => i.sprint_id).filter(Boolean))];
	const sprintNames = Object.fromEntries(
		(await db.query("SELECT id, name FROM public.sprints WHERE id = ANY($1::UUID[])", [sprintIds])).rows.map(
			(s) => [s.id, s.name],
		),
	);

	for (const issue of after) {
		const prev = prevById.get(issue.id);
		for (const change of describeChanges(prev, issue, sprintNames)) {
			await logActivity(db, {
				projectId,
				taskId: issue.id,
				userId: actor.id,
				userName: actor.name,
				...change,
			});
		}
		const base = { actorId: actor.id, projectId, taskId: issue.id, title: issue.title };
		if (issue.assigned_to && prev.assigned_to !== issue.assigned_to) {
			await notify(db, {
				...base,
				userIds: [issue.assigned_to],
				type: "assignment",
				message: `${actor.name} assigned you ${issue.task_key}`,
			});
		} else if (prev.status !== issue.status) {
			await notify(db, {
				...base,
				userIds: [issue.assigned_to, issue.created_by],
				type: "status_change",
				message: `${actor.name} moved ${issue.task_key} to ${STATUS_LABEL[issue.status]}`,
			});
		}
	}
};

module.exports = {
	STATUSES,
	PRIORITIES,
	TYPES,
	STATUS_LABEL,
	ISSUE_SELECT,
	fetchIssues,
	actorName,
	assertReferences,
	nextPosition,
	positionBetween,
	updateRow,
	recordChanges,
};
