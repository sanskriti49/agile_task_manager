const { pool, withTransaction } = require("../config/db");
const { HttpError } = require("../utils/httpError");
const { logActivity } = require("../services/activity");
const { notify } = require("../services/notifications");
const { emitToProject } = require("../services/realtime");
const { actorName } = require("../services/issues");

const DAY = 24 * 60 * 60 * 1000;

const getSprint = async (db, projectId, sprintId) => {
	const { rows } = await db.query("SELECT * FROM public.sprints WHERE id = $1 AND project_id = $2", [
		sprintId,
		projectId,
	]);
	if (!rows[0]) throw new HttpError(404, "Sprint not found");
	return rows[0];
};

/** Record a sprint event, and tell the team when it is one they need to know about. */
const record = async (db, req, sprint, { action, verb, notifyType }) => {
	const actorId = req.user.userId;
	const name = await actorName(db, actorId);
	const projectId = sprint.project_id;
	await logActivity(db, { projectId, userId: actorId, userName: name, action, message: `${verb} ${sprint.name}` });
	if (!notifyType) return;
	const { rows } = await db.query("SELECT user_id FROM public.projects_members WHERE project_id = $1", [projectId]);
	await notify(db, {
		userIds: rows.map((r) => r.user_id),
		actorId,
		projectId,
		type: notifyType,
		title: sprint.name,
		message: `${name} ${verb} ${sprint.name}`,
	});
};

exports.getProjectSprints = async (req, res) => {
	const { rows } = await pool.query(
		`SELECT s.*,
			COUNT(t.id)::INT AS total_issues,
			COUNT(t.id) FILTER (WHERE t.status = 'done')::INT AS completed_issues,
			COALESCE(SUM(t.story_points), 0)::INT AS total_points,
			COALESCE(SUM(t.story_points) FILTER (WHERE t.status = 'done'), 0)::INT AS completed_points
		 FROM public.sprints s LEFT JOIN public.tasks t ON t.sprint_id = s.id
		 WHERE s.project_id = $1
		 GROUP BY s.id
		 ORDER BY CASE s.status WHEN 'active' THEN 1 WHEN 'planned' THEN 2 ELSE 3 END,
			CASE WHEN s.status = 'completed' THEN s.completed_at END DESC, s.created_at`,
		[req.params.projectId],
	);
	res.json(rows);
};

exports.createSprint = async (req, res) => {
	const { projectId } = req.params;
	const { goal, start_date, end_date } = req.body;

	// Left unnamed, a sprint continues the project's numbering.
	let { name } = req.body;
	if (!name) {
		const { rows } = await pool.query(
			`SELECT COALESCE(MAX(SUBSTRING(name FROM '^Sprint ([0-9]{1,6})')::INT), 0) + 1 AS n
			 FROM public.sprints WHERE project_id = $1`,
			[projectId],
		);
		name = `Sprint ${rows[0].n}`;
	}

	const { rows } = await pool.query(
		`INSERT INTO public.sprints (project_id, name, goal, start_date, end_date, status)
		 VALUES ($1, $2, $3, $4, $5, 'planned') RETURNING *`,
		[projectId, name, goal || "", start_date || null, end_date || null],
	);
	await record(pool, req, rows[0], { action: "SPRINT_CREATED", verb: "created" });
	emitToProject(projectId, "sprints:changed");
	res.status(201).json(rows[0]);
};

const EDITABLE = ["name", "goal", "start_date", "end_date"];

const applyEdits = (sprint, body) => {
	const next = { ...sprint };
	for (const field of EDITABLE) if (body[field] !== undefined) next[field] = body[field];
	if (next.start_date && next.end_date && next.end_date < next.start_date) {
		throw new HttpError(400, "The sprint cannot end before it starts");
	}
	return next;
};

exports.updateSprint = async (req, res) => {
	const { projectId, sprintId } = req.params;
	const sprint = await getSprint(pool, projectId, sprintId);
	if (sprint.status === "completed") throw new HttpError(400, "A completed sprint cannot be edited");
	const next = applyEdits(sprint, req.body);
	const { rows } = await pool.query(
		`UPDATE public.sprints SET name = $1, goal = $2, start_date = $3, end_date = $4, updated_at = NOW()
		 WHERE id = $5 RETURNING *`,
		[next.name, next.goal, next.start_date, next.end_date, sprintId],
	);
	emitToProject(projectId, "sprints:changed");
	res.json(rows[0]);
};

exports.deleteSprint = async (req, res) => {
	const { projectId, sprintId } = req.params;
	const sprint = await getSprint(pool, projectId, sprintId);
	if (sprint.status !== "planned") throw new HttpError(400, "Only a sprint that has not started can be deleted");
	// Its issues fall back to the backlog through the foreign key.
	await pool.query("DELETE FROM public.sprints WHERE id = $1", [sprintId]);
	emitToProject(projectId, "sprints:changed");
	emitToProject(projectId, "issues:refresh");
	res.json({ id: sprintId });
};

exports.startSprint = async (req, res) => {
	const { projectId, sprintId } = req.params;

	const sprint = await withTransaction(async (db) => {
		await db.query("SELECT 1 FROM public.projects WHERE id = $1 FOR UPDATE", [projectId]);
		const current = await getSprint(db, projectId, sprintId);
		if (current.status !== "planned") throw new HttpError(400, `${current.name} has already started`);

		const { rows: active } = await db.query(
			"SELECT name FROM public.sprints WHERE project_id = $1 AND status = 'active'",
			[projectId],
		);
		if (active[0]) throw new HttpError(400, `Complete ${active[0].name} before starting another sprint`);

		const next = applyEdits(current, req.body);
		const { rows } = await db.query(
			`UPDATE public.sprints s
			 SET status = 'active', started_at = NOW(), updated_at = NOW(), name = $1, goal = $2,
				start_date = COALESCE($3::DATE, CURRENT_DATE),
				end_date = COALESCE($4::DATE, COALESCE($3::DATE, CURRENT_DATE) + 14),
				committed_points = (SELECT COALESCE(SUM(story_points), 0) FROM public.tasks WHERE sprint_id = s.id),
				committed_issues = (SELECT COUNT(*) FROM public.tasks WHERE sprint_id = s.id)
			 WHERE id = $5 RETURNING *`,
			[next.name, next.goal, next.start_date, next.end_date, sprintId],
		);
		await record(db, req, rows[0], { action: "SPRINT_STARTED", verb: "started", notifyType: "sprint_start" });
		return rows[0];
	});

	emitToProject(projectId, "sprints:changed");
	res.json(sprint);
};

/** Close a sprint. Unfinished issues go to `moveTo`, or the backlog if it is null. */
exports.completeSprint = async (req, res) => {
	const { projectId, sprintId } = req.params;
	const { moveTo } = req.body;

	const { sprint, moved } = await withTransaction(async (db) => {
		await db.query("SELECT 1 FROM public.projects WHERE id = $1 FOR UPDATE", [projectId]);
		const current = await getSprint(db, projectId, sprintId);
		if (current.status !== "active") throw new HttpError(400, `${current.name} is not active`);
		if (moveTo) {
			const target = await getSprint(db, projectId, moveTo);
			if (target.status !== "planned") throw new HttpError(400, "Unfinished work can only move to an upcoming sprint");
		}
		const { rowCount } = await db.query(
			"UPDATE public.tasks SET sprint_id = $1, updated_at = NOW() WHERE sprint_id = $2 AND status <> 'done'",
			[moveTo || null, sprintId],
		);
		const { rows } = await db.query(
			`UPDATE public.sprints SET status = 'completed', completed_at = NOW(), updated_at = NOW()
			 WHERE id = $1 RETURNING *`,
			[sprintId],
		);
		await record(db, req, rows[0], {
			action: "SPRINT_COMPLETED",
			verb: "completed",
			notifyType: "sprint_complete",
		});
		return { sprint: rows[0], moved: rowCount };
	});

	emitToProject(projectId, "sprints:changed");
	emitToProject(projectId, "issues:refresh");
	res.json({ ...sprint, moved });
};

exports.getSprintBurndown = async (req, res) => {
	const { projectId, sprintId } = req.params;
	const sprint = await getSprint(pool, projectId, sprintId);

	const { rows: issues } = await pool.query(
		`SELECT story_points, (completed_at AT TIME ZONE 'UTC')::DATE AS done_on
		 FROM public.tasks WHERE sprint_id = $1`,
		[sprintId],
	);

	const totalPoints = issues.reduce((sum, i) => sum + i.story_points, 0);
	// A team that does not estimate still gets a chart, counted in issues.
	const unit = totalPoints > 0 ? "points" : "issues";
	const weight = (i) => (unit === "points" ? i.story_points : 1);

	// Work a closed sprint did not finish has moved on; the difference from the
	// commitment is what was left over.
	const current = unit === "points" ? totalPoints : issues.length;
	const committed = (unit === "points" ? sprint.committed_points : sprint.committed_issues) || 0;
	const total = sprint.status === "completed" ? Math.max(current, committed) : current;

	const today = new Date().toISOString().slice(0, 10);
	const start = sprint.start_date || today;
	const plannedEnd = sprint.end_date || new Date(Date.parse(start) + 14 * DAY).toISOString().slice(0, 10);
	const closedOn = sprint.completed_at?.toISOString().slice(0, 10);
	const lastReal = closedOn || today;
	const end = lastReal > plannedEnd ? lastReal : plannedEnd;

	const span = Math.max(1, Math.round((Date.parse(plannedEnd) - Date.parse(start)) / DAY));
	const length = Math.min(120, Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / DAY)));
	const days = Array.from({ length: length + 1 }, (_, i) => {
		const date = new Date(Date.parse(start) + i * DAY).toISOString().slice(0, 10);
		const done = issues.filter((x) => x.done_on && x.done_on <= date).reduce((s, x) => s + weight(x), 0);
		return {
			date,
			ideal: Math.round(Math.max(0, total * (1 - i / span)) * 10) / 10,
			remaining: date <= lastReal ? total - done : null,
		};
	});

	res.json({ sprint, unit, total, days });
};
