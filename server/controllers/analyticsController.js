const { pool } = require("../config/db");
const { ISSUE_SELECT } = require("../services/issues");

const DAY_SECONDS = 86400;

const round1 = (n) => (n === null || n === undefined ? null : Math.round(Number(n) * 10) / 10);

/**
 * Compare the pace a sprint has kept so far with the pace it needs. Both come
 * from the sprint itself, and nothing is predicted until a day has passed.
 */
const forecast = (sprint) => {
	if (!sprint) return null;
	const today = new Date().toISOString().slice(0, 10);
	const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / (DAY_SECONDS * 1000));
	const unit = sprint.total_points > 0 ? "points" : "issues";
	const total = unit === "points" ? sprint.total_points : sprint.total_issues;
	const done = unit === "points" ? sprint.completed_points : sprint.completed_issues;
	const remaining = total - done;
	const elapsed = Math.max(0, daysBetween(sprint.start_date, today));
	const daysLeft = daysBetween(today, sprint.end_date);
	const pace = elapsed >= 1 ? done / elapsed : null;
	const needed = daysLeft > 0 ? remaining / daysLeft : null;

	let state = "early";
	if (remaining === 0 && total > 0) state = "done";
	else if (total === 0) state = "empty";
	else if (daysLeft < 0) state = "overdue";
	else if (pace !== null) state = needed !== null && pace >= needed ? "on_track" : "behind";

	return {
		sprint: { id: sprint.id, name: sprint.name, start_date: sprint.start_date, end_date: sprint.end_date },
		unit,
		total,
		done,
		remaining,
		daysLeft,
		pace: round1(pace),
		needed: round1(needed),
		state,
	};
};

exports.getProjectAnalytics = async (req, res) => {
	const { projectId } = req.params;
	const query = (sql) => pool.query(sql, [projectId]).then((r) => r.rows);

	const [[summary], byStatus, [flow], slowest, throughput, workload, velocity, [active]] = await Promise.all([
		query(`SELECT
				COUNT(*) FILTER (WHERE status <> 'done')::INT AS open,
				COUNT(*) FILTER (WHERE status IN ('inprogress', 'inreview'))::INT AS in_flight,
				COUNT(*) FILTER (WHERE completed_at >= NOW() - INTERVAL '30 days')::INT AS done_30d,
				COUNT(*) FILTER (WHERE status <> 'done' AND due_date < CURRENT_DATE)::INT AS overdue,
				COUNT(*) FILTER (WHERE status <> 'done' AND assigned_to IS NULL)::INT AS unassigned
			FROM public.tasks WHERE project_id = $1`),
		query(`SELECT s.status, COUNT(t.id)::INT AS count, COALESCE(SUM(t.story_points), 0)::INT AS points,
				w.wip_limit,
				ROUND((AVG(EXTRACT(EPOCH FROM NOW() - t.updated_at)) / ${DAY_SECONDS})::NUMERIC, 1)::FLOAT AS avg_idle_days
			FROM unnest(ARRAY['backlog','todo','inprogress','inreview']) WITH ORDINALITY AS s(status, n)
			LEFT JOIN public.tasks t ON t.project_id = $1 AND t.status = s.status
			LEFT JOIN public.project_wip_limits w ON w.project_id = $1 AND w.column_id = s.status
			GROUP BY s.status, s.n, w.wip_limit ORDER BY s.n`),
		// Cycle time needs both ends recorded. Issues without them are counted
		// out rather than estimated.
		query(`SELECT
				COUNT(*) FILTER (WHERE started_at IS NOT NULL)::INT AS cycle_sample,
				PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM completed_at - started_at) / ${DAY_SECONDS})
					FILTER (WHERE started_at IS NOT NULL) AS cycle_median,
				PERCENTILE_CONT(0.85) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM completed_at - started_at) / ${DAY_SECONDS})
					FILTER (WHERE started_at IS NOT NULL) AS cycle_p85,
				PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM completed_at - created_at) / ${DAY_SECONDS}) AS lead_median,
				COUNT(*)::INT AS lead_sample
			FROM public.tasks
			WHERE project_id = $1 AND status = 'done' AND completed_at >= NOW() - INTERVAL '90 days'`),
		query(`SELECT t.id, t.task_key, t.title, t.status, u.name AS assignee_name,
				ROUND((EXTRACT(EPOCH FROM NOW() - t.updated_at) / ${DAY_SECONDS})::NUMERIC, 1)::FLOAT AS idle_days
			FROM public.tasks t LEFT JOIN public.users u ON u.id = t.assigned_to
			WHERE t.project_id = $1 AND t.status IN ('inprogress', 'inreview')
				AND t.updated_at < NOW() - INTERVAL '3 days'
			ORDER BY t.updated_at LIMIT 5`),
		query(`SELECT w::DATE AS week,
				(SELECT COUNT(*)::INT FROM public.tasks WHERE project_id = $1
					AND created_at >= w AND created_at < w + INTERVAL '7 days') AS created,
				(SELECT COUNT(*)::INT FROM public.tasks WHERE project_id = $1
					AND completed_at >= w AND completed_at < w + INTERVAL '7 days') AS completed
			FROM generate_series(DATE_TRUNC('week', NOW()) - INTERVAL '7 weeks', DATE_TRUNC('week', NOW()), INTERVAL '7 days') w
			ORDER BY w`),
		query(`SELECT u.id, u.name, u.avatar_url,
				COUNT(t.id) FILTER (WHERE t.status IN ('backlog', 'todo'))::INT AS todo,
				COUNT(t.id) FILTER (WHERE t.status IN ('inprogress', 'inreview'))::INT AS in_flight,
				COALESCE(SUM(t.story_points) FILTER (WHERE t.status <> 'done'), 0)::INT AS points
			FROM public.projects_members pm
			JOIN public.users u ON u.id = pm.user_id
			LEFT JOIN public.tasks t ON t.project_id = pm.project_id AND t.assigned_to = u.id
			WHERE pm.project_id = $1
			GROUP BY u.id ORDER BY COUNT(t.id) FILTER (WHERE t.status <> 'done') DESC, u.name`),
		query(`SELECT s.id, s.name, s.committed_points,
				COALESCE(SUM(t.story_points) FILTER (WHERE t.status = 'done'), 0)::INT AS completed_points,
				COUNT(t.id) FILTER (WHERE t.status = 'done')::INT AS completed_issues
			FROM public.sprints s LEFT JOIN public.tasks t ON t.sprint_id = s.id
			WHERE s.project_id = $1 AND s.status = 'completed'
			GROUP BY s.id ORDER BY s.completed_at DESC LIMIT 6`),
		query(`SELECT s.id, s.name, s.start_date, s.end_date,
				COUNT(t.id)::INT AS total_issues,
				COUNT(t.id) FILTER (WHERE t.status = 'done')::INT AS completed_issues,
				COALESCE(SUM(t.story_points), 0)::INT AS total_points,
				COALESCE(SUM(t.story_points) FILTER (WHERE t.status = 'done'), 0)::INT AS completed_points
			FROM public.sprints s LEFT JOIN public.tasks t ON t.sprint_id = s.id
			WHERE s.project_id = $1 AND s.status = 'active' GROUP BY s.id`),
	]);

	res.json({
		summary,
		byStatus,
		flow: {
			cycleMedian: round1(flow.cycle_median),
			cycleP85: round1(flow.cycle_p85),
			cycleSample: flow.cycle_sample,
			leadMedian: round1(flow.lead_median),
			leadSample: flow.lead_sample,
		},
		stale: slowest,
		throughput,
		workload,
		velocity: velocity.reverse(),
		forecast: forecast(active),
	});
};

/**
 * What each person would say at standup, worked out from the board: finished
 * since `since`, in progress now, and what is in their way.
 */
exports.getStandup = async (req, res) => {
	const { projectId } = req.params;
	const requested = new Date(String(req.query.since || ""));
	const oldest = Date.now() - 14 * DAY_SECONDS * 1000;
	const since = Number.isNaN(requested.getTime())
		? new Date(Date.now() - DAY_SECONDS * 1000)
		: new Date(Math.max(requested.getTime(), oldest));

	const [{ rows: members }, { rows: issues }, { rows: blockers }] = await Promise.all([
		pool.query(
			`SELECT u.id, u.name, u.avatar_url FROM public.projects_members pm JOIN public.users u ON u.id = pm.user_id
			 WHERE pm.project_id = $1 AND pm.role <> 'viewer' ORDER BY u.name`,
			[projectId],
		),
		pool.query(
			`${ISSUE_SELECT}
			 LEFT JOIN public.sprints s ON s.id = t.sprint_id
			 WHERE t.project_id = $1 AND t.assigned_to IS NOT NULL AND (
				(t.status = 'done' AND t.completed_at >= $2)
				OR t.status IN ('inprogress', 'inreview')
				OR (t.status = 'todo' AND s.status = 'active'))
			 ORDER BY t.position`,
			[projectId, since],
		),
		pool.query(
			`SELECT d.depends_on_task_id AS issue_id, b.task_key, b.title, u.name AS assignee_name
			 FROM public.task_dependencies d
			 JOIN public.tasks b ON b.id = d.task_id AND b.status <> 'done'
			 LEFT JOIN public.users u ON u.id = b.assigned_to
			 WHERE b.project_id = $1`,
			[projectId],
		),
	]);

	const blockersOf = (id) => blockers.filter((b) => b.issue_id === id).map(({ issue_id: _, ...b }) => b);
	const isMine = (person) => (i) => i.assigned_to === person.id;
	res.json({
		since,
		people: members.map((person) => {
			const mine = issues.filter(isMine(person));
			const now = mine
				.filter((i) => ["inprogress", "inreview"].includes(i.status))
				.map((i) => ({ ...i, blockers: blockersOf(i.id) }));
			return {
				...person,
				done: mine.filter((i) => i.status === "done"),
				now,
				next: mine.filter((i) => i.status === "todo").slice(0, now.length ? 1 : 2)
					.map((i) => ({ ...i, blockers: blockersOf(i.id) })),
			};
		}),
	});
};

/** Everything assigned to me that is open, plus what I finished this week. */
exports.getMyWork = async (req, res) => {
	const { rows } = await pool.query(
		`SELECT i.*, p.name AS project_name, s.name AS sprint_name, s.status AS sprint_status
		 FROM (${ISSUE_SELECT}
			WHERE t.assigned_to = $1
				AND (t.status <> 'done' OR t.completed_at >= NOW() - INTERVAL '7 days')) i
		 JOIN public.projects p ON p.id = i.project_id
		 JOIN public.projects_members pm ON pm.project_id = p.id AND pm.user_id = $1
		 LEFT JOIN public.sprints s ON s.id = i.sprint_id
		 ORDER BY i.due_date NULLS LAST, i.position`,
		[req.user.userId],
	);
	res.json(rows);
};
