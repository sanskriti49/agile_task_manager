const crypto = require("crypto");
const { pool, withTransaction } = require("../config/db");
const { HttpError } = require("../utils/httpError");
const { logActivity } = require("../services/activity");
const { notify } = require("../services/notifications");
const { emitToProject, evict } = require("../services/realtime");
const { ISSUE_SELECT, STATUS_LABEL, actorName } = require("../services/issues");

const DEFAULT_WIP = { inprogress: 4, inreview: 3 };
const INVITE_DAYS = 7;

const keyFromName = (name) => {
	const words = name.toUpperCase().replace(/[^A-Z ]/g, "").split(/\s+/).filter(Boolean);
	const key = words.length > 1 ? words.map((w) => w[0]).join("") : (words[0] || "");
	return key.length >= 2 ? key.slice(0, 5) : "PRJ";
};

exports.getUserProjects = async (req, res) => {
	const { rows } = await pool.query(
		`SELECT p.id, p.name, p.key, p.description, p.created_at, pm.role,
			(SELECT COUNT(*)::INT FROM public.tasks t WHERE t.project_id = p.id AND t.status <> 'done') AS open_issues,
			(SELECT COUNT(*)::INT FROM public.tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_issues,
			(SELECT MAX(t.updated_at) FROM public.tasks t WHERE t.project_id = p.id) AS last_activity,
			(SELECT row_to_json(s) FROM (
				SELECT id, name, end_date::TEXT FROM public.sprints
				WHERE project_id = p.id AND status = 'active') s) AS active_sprint,
			(SELECT json_agg(json_build_object('id', u.id, 'name', u.name, 'avatar_url', u.avatar_url) ORDER BY m.joined_at)
			 FROM public.projects_members m JOIN public.users u ON u.id = m.user_id
			 WHERE m.project_id = p.id) AS members
		 FROM public.projects p
		 JOIN public.projects_members pm ON pm.project_id = p.id AND pm.user_id = $1
		 ORDER BY last_activity DESC NULLS LAST, p.created_at DESC`,
		[req.user.userId],
	);
	res.json(rows);
};

exports.createProject = async (req, res) => {
	const { name, description } = req.body;
	const { userId } = req.user;

	const project = await withTransaction(async (db) => {
		const { rows } = await db.query(
			`INSERT INTO public.projects (name, description, key, created_by)
			 VALUES ($1, $2, $3, $4) RETURNING id, name, key, description, created_at`,
			[name, description, req.body.key || keyFromName(name), userId],
		);
		await db.query(
			"INSERT INTO public.projects_members (project_id, user_id, role) VALUES ($1, $2, 'owner')",
			[rows[0].id, userId],
		);
		for (const [column, limit] of Object.entries(DEFAULT_WIP)) {
			await db.query(
				"INSERT INTO public.project_wip_limits (project_id, column_id, wip_limit) VALUES ($1, $2, $3)",
				[rows[0].id, column, limit],
			);
		}
		await logActivity(db, {
			projectId: rows[0].id,
			userId,
			userName: await actorName(db, userId),
			action: "PROJECT_MEMBER_ADDED",
			message: `created the project ${name}`,
		});
		return rows[0];
	});
	res.status(201).json({ ...project, role: "owner" });
};

exports.getProjectById = async (req, res) => {
	const { projectId } = req.params;
	const [project, members, limits] = await Promise.all([
		pool.query("SELECT id, name, key, description, created_at FROM public.projects WHERE id = $1", [projectId]),
		pool.query(
			`SELECT u.id, u.name, u.email, u.avatar_url, pm.role, pm.joined_at
			 FROM public.projects_members pm JOIN public.users u ON u.id = pm.user_id
			 WHERE pm.project_id = $1 ORDER BY u.name`,
			[projectId],
		),
		pool.query("SELECT column_id, wip_limit FROM public.project_wip_limits WHERE project_id = $1", [projectId]),
	]);
	res.json({
		...project.rows[0],
		role: req.projectRole,
		members: members.rows,
		wipLimits: Object.fromEntries(limits.rows.map((r) => [r.column_id, r.wip_limit])),
	});
};

/**
 * Issues for the board and backlog. Work finished in a closed sprint, or more
 * than two weeks ago outside one, is left out so the payload stays proportional
 * to live work instead of to the project's age. It is still reachable by search.
 */
exports.getProjectIssues = async (req, res) => {
	const { rows } = await pool.query(
		`${ISSUE_SELECT}
		 LEFT JOIN public.sprints s ON s.id = t.sprint_id
		 WHERE t.project_id = $1 AND NOT (
			t.status = 'done' AND CASE
				WHEN s.id IS NULL THEN t.completed_at < NOW() - INTERVAL '14 days'
				ELSE s.status = 'completed'
			END)
		 ORDER BY t.position`,
		[req.params.projectId],
	);
	res.json(rows);
};

const csvCell = (value) => {
	let text = value === null || value === undefined ? "" : String(value);
	// Excel and Sheets run a cell that starts with one of these as a formula.
	if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
	return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Every issue in the project as CSV, with headings other trackers recognise. */
exports.exportIssues = async (req, res) => {
	const { rows } = await pool.query(
		`SELECT t.*, u.email AS assignee, s.name AS sprint
		 FROM public.tasks t
		 LEFT JOIN public.users u ON u.id = t.assigned_to
		 LEFT JOIN public.sprints s ON s.id = t.sprint_id
		 WHERE t.project_id = $1 ORDER BY t.created_at, t.task_key`,
		[req.params.projectId],
	);
	const columns = {
		"Issue key": (t) => t.task_key,
		"Issue Type": (t) => t.type,
		Summary: (t) => t.title,
		Description: (t) => t.description,
		Status: (t) => STATUS_LABEL[t.status],
		Priority: (t) => t.priority,
		Assignee: (t) => t.assignee,
		Sprint: (t) => t.sprint,
		"Story Points": (t) => t.story_points,
		"Due Date": (t) => t.due_date,
		Labels: (t) => t.tags.join(" "),
		Created: (t) => t.created_at.toISOString(),
		Resolved: (t) => t.completed_at?.toISOString(),
	};
	const lines = [
		Object.keys(columns).join(","),
		...rows.map((t) => Object.values(columns).map((read) => csvCell(read(t))).join(",")),
	];
	res.type("text/csv").attachment("issues.csv").send(`${lines.join("\r\n")}\r\n`);
};

/** Resolve a link such as ?issue=FLUX-103 to an issue. */
exports.getIssueByKey = async (req, res) => {
	const { rows } = await pool.query(
		"SELECT id FROM public.tasks WHERE project_id = $1 AND task_key = $2",
		[req.params.projectId, String(req.params.key).toUpperCase()],
	);
	if (!rows[0]) throw new HttpError(404, "Issue not found");
	res.json(rows[0]);
};

exports.updateProject = async (req, res) => {
	const { projectId } = req.params;
	const { name = null, description = null, key = null } = req.body;

	const project = await withTransaction(async (db) => {
		const { rows: prev } = await db.query("SELECT key FROM public.projects WHERE id = $1 FOR UPDATE", [projectId]);
		const { rows } = await db.query(
			`UPDATE public.projects
			 SET name = COALESCE($1, name), description = COALESCE($2, description), key = COALESCE($3, key)
			 WHERE id = $4 RETURNING id, name, key, description`,
			[name, description, key, projectId],
		);
		if (key && key !== prev[0].key) {
			await db.query(
				`UPDATE public.tasks SET task_key = $1 || SUBSTRING(task_key FROM '-[0-9]+$')
				 WHERE project_id = $2 AND split_part(task_key, '-', 1) = $3`,
				[key, projectId, prev[0].key],
			);
		}
		return rows[0];
	});
	emitToProject(projectId, "project:changed");
	res.json(project);
};

exports.setWipLimits = async (req, res) => {
	const { projectId } = req.params;
	const { columnId, limit } = req.body;
	if (limit) {
		await pool.query(
			`INSERT INTO public.project_wip_limits (project_id, column_id, wip_limit) VALUES ($1, $2, $3)
			 ON CONFLICT (project_id, column_id) DO UPDATE SET wip_limit = EXCLUDED.wip_limit`,
			[projectId, columnId, limit],
		);
	} else {
		await pool.query("DELETE FROM public.project_wip_limits WHERE project_id = $1 AND column_id = $2", [
			projectId,
			columnId,
		]);
	}
	emitToProject(projectId, "project:changed");
	res.json({ columnId, limit });
};

exports.deleteProject = async (req, res) => {
	if (req.projectRole !== "owner") throw new HttpError(403, "Only the project owner can delete it");
	const { projectId } = req.params;
	// Everything that belongs to a project cascades from this row.
	await pool.query("DELETE FROM public.projects WHERE id = $1", [projectId]);
	emitToProject(projectId, "project:deleted");
	res.json({ id: projectId });
};

// Members --------------------------------------------------------------------

const getMember = async (projectId, userId) => {
	const { rows } = await pool.query(
		`SELECT pm.role, u.name FROM public.projects_members pm JOIN public.users u ON u.id = pm.user_id
		 WHERE pm.project_id = $1 AND pm.user_id = $2`,
		[projectId, userId],
	);
	if (!rows[0]) throw new HttpError(404, "That person is not in this project");
	return rows[0];
};

exports.addProjectMember = async (req, res) => {
	const { projectId } = req.params;
	const { email, role } = req.body;
	const { userId: actorId } = req.user;

	const { rows } = await pool.query(
		"SELECT id, name, email, avatar_url FROM public.users WHERE email = $1",
		[email],
	);
	const user = rows[0];
	if (!user) {
		throw new HttpError(404, "Nobody has signed up with that email yet. Send them an invite link instead.");
	}
	await withTransaction(async (db) => {
		const { rowCount } = await db.query(
			`INSERT INTO public.projects_members (project_id, user_id, role) VALUES ($1, $2, $3)
			 ON CONFLICT DO NOTHING`,
			[projectId, user.id, role],
		);
		if (!rowCount) throw new HttpError(409, `${user.name} is already in this project`);

		const name = await actorName(db, actorId);
		const { rows: project } = await db.query("SELECT name FROM public.projects WHERE id = $1", [projectId]);
		await notify(db, {
			userIds: [user.id],
			actorId,
			projectId,
			type: "member_added",
			title: project[0].name,
			message: `${name} added you to ${project[0].name}`,
		});
		await logActivity(db, {
			projectId,
			userId: actorId,
			userName: name,
			action: "PROJECT_MEMBER_ADDED",
			message: `added ${user.name} to the project`,
		});
	});
	emitToProject(projectId, "project:changed");
	res.status(201).json({ ...user, role });
};

exports.removeProjectMember = async (req, res) => {
	const { projectId, userId } = req.params;
	const isSelf = userId === req.user.userId;
	if (!isSelf && !["owner", "admin"].includes(req.projectRole)) {
		throw new HttpError(403, "Only project owners and admins can remove people");
	}
	const member = await getMember(projectId, userId);
	if (member.role === "owner") throw new HttpError(400, "The project owner cannot be removed");
	if (!isSelf && member.role === "admin" && req.projectRole !== "owner") {
		throw new HttpError(403, "Only the owner can remove an admin");
	}

	await withTransaction(async (db) => {
		await db.query("DELETE FROM public.projects_members WHERE project_id = $1 AND user_id = $2", [projectId, userId]);
		await db.query("UPDATE public.tasks SET assigned_to = NULL WHERE project_id = $1 AND assigned_to = $2", [
			projectId,
			userId,
		]);
		await logActivity(db, {
			projectId,
			userId: req.user.userId,
			userName: await actorName(db, req.user.userId),
			action: "PROJECT_MEMBER_REMOVED",
			message: isSelf ? "left the project" : `removed ${member.name} from the project`,
		});
	});
	evict(projectId, userId);
	emitToProject(projectId, "project:changed");
	emitToProject(projectId, "issues:refresh");
	res.json({ id: userId });
};

exports.updateMemberRole = async (req, res) => {
	const { projectId, userId } = req.params;
	const { role } = req.body;
	const member = await getMember(projectId, userId);
	if (member.role === "owner") throw new HttpError(400, "The owner's role cannot be changed");
	if ((role === "admin" || member.role === "admin") && req.projectRole !== "owner") {
		throw new HttpError(403, "Only the owner can add or change admins");
	}
	await pool.query("UPDATE public.projects_members SET role = $1 WHERE project_id = $2 AND user_id = $3", [
		role,
		projectId,
		userId,
	]);
	emitToProject(projectId, "project:changed");
	res.json({ id: userId, role });
};

// Invite links ---------------------------------------------------------------

exports.listInvites = async (req, res) => {
	const { rows } = await pool.query(
		`SELECT id, token, role, expires_at FROM public.project_invites
		 WHERE project_id = $1 AND expires_at > NOW() ORDER BY created_at DESC`,
		[req.params.projectId],
	);
	res.json(rows);
};

exports.createInvite = async (req, res) => {
	if (req.body.role === "admin" && req.projectRole !== "owner") {
		throw new HttpError(403, "Only the owner can invite admins");
	}
	const { rows } = await pool.query(
		`INSERT INTO public.project_invites (project_id, token, role, created_by, expires_at)
		 VALUES ($1, $2, $3, $4, NOW() + make_interval(days => $5))
		 RETURNING id, token, role, expires_at`,
		[
			req.params.projectId,
			crypto.randomBytes(24).toString("base64url"),
			req.body.role,
			req.user.userId,
			INVITE_DAYS,
		],
	);
	res.status(201).json(rows[0]);
};

exports.revokeInvite = async (req, res) => {
	await pool.query("DELETE FROM public.project_invites WHERE id = $1 AND project_id = $2", [
		req.params.inviteId,
		req.params.projectId,
	]);
	res.json({ id: req.params.inviteId });
};

const findInvite = async (token) => {
	const { rows } = await pool.query(
		`SELECT i.project_id, i.role, p.name AS project_name, u.name AS invited_by
		 FROM public.project_invites i
		 JOIN public.projects p ON p.id = i.project_id
		 LEFT JOIN public.users u ON u.id = i.created_by
		 WHERE i.token = $1 AND i.expires_at > NOW()`,
		[token],
	);
	if (!rows[0]) throw new HttpError(404, "This invite link has expired or been revoked");
	return rows[0];
};

exports.getInvite = async (req, res) => {
	const { project_name, invited_by, role } = await findInvite(req.params.token);
	res.json({ project_name, invited_by, role });
};

exports.acceptInvite = async (req, res) => {
	const invite = await findInvite(req.params.token);
	const { rowCount } = await pool.query(
		`INSERT INTO public.projects_members (project_id, user_id, role) VALUES ($1, $2, $3)
		 ON CONFLICT DO NOTHING`,
		[invite.project_id, req.user.userId, invite.role],
	);
	if (rowCount) {
		await logActivity(pool, {
			projectId: invite.project_id,
			userId: req.user.userId,
			userName: await actorName(pool, req.user.userId),
			action: "PROJECT_MEMBER_ADDED",
			message: "joined the project",
		});
		emitToProject(invite.project_id, "project:changed");
	}
	res.json({ projectId: invite.project_id });
};

// Git webhook ----------------------------------------------------------------

exports.getWebhook = async (req, res) => {
	const { rows } = await pool.query("SELECT webhook_secret FROM public.projects WHERE id = $1", [req.params.projectId]);
	res.json({ secret: rows[0].webhook_secret });
};

exports.rotateWebhook = async (req, res) => {
	const { rows } = await pool.query(
		"UPDATE public.projects SET webhook_secret = $1 WHERE id = $2 RETURNING webhook_secret",
		[crypto.randomBytes(24).toString("hex"), req.params.projectId],
	);
	res.json({ secret: rows[0].webhook_secret });
};
