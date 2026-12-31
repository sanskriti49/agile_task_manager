const { pool } = require("../config/db");

const EMPTY = { projects: [], issues: [], comments: [] };

exports.globalSearch = async (req, res) => {
	const q = String(req.query.q || "").trim().slice(0, 100);
	if (q.length < 2) return res.json(EMPTY);

	const { userId } = req.user;
	// "%" and "_" are wildcards to LIKE but ordinary characters to a person.
	const escaped = q.replace(/[\\%_]/g, "\\$&");
	const pattern = `%${escaped}%`;

	const [projects, issues, comments] = await Promise.all([
		pool.query(
			`SELECT p.id, p.name, p.key FROM public.projects p
			 JOIN public.projects_members pm ON pm.project_id = p.id AND pm.user_id = $1
			 WHERE p.name ILIKE $2 OR p.key ILIKE $2 ORDER BY p.name LIMIT 5`,
			[userId, pattern],
		),
		pool.query(
			`SELECT t.id, t.project_id, t.task_key, t.title, t.type, t.status, t.priority, p.name AS project_name
			 FROM public.tasks t
			 JOIN public.projects p ON p.id = t.project_id
			 JOIN public.projects_members pm ON pm.project_id = p.id AND pm.user_id = $1
			 WHERE t.title ILIKE $2 OR t.task_key ILIKE $2 OR t.description ILIKE $2
				OR EXISTS (SELECT 1 FROM unnest(t.tags) tag WHERE tag ILIKE $2)
			 ORDER BY (t.task_key ILIKE $3) DESC, (t.title ILIKE $2) DESC, (t.status = 'done'), t.updated_at DESC
			 LIMIT 12`,
			[userId, pattern, escaped],
		),
		pool.query(
			`SELECT c.id, c.body, t.project_id, t.task_key, t.title AS task_title, u.name AS author_name
			 FROM public.comments c
			 JOIN public.tasks t ON t.id = c.task_id
			 JOIN public.projects_members pm ON pm.project_id = t.project_id AND pm.user_id = $1
			 LEFT JOIN public.users u ON u.id = c.author_id
			 WHERE c.body ILIKE $2 ORDER BY c.created_at DESC LIMIT 5`,
			[userId, pattern],
		),
	]);
	res.json({ projects: projects.rows, issues: issues.rows, comments: comments.rows });
};
