const jwt = require("jsonwebtoken");
const { pool } = require("../config/db");
const { HttpError } = require("../utils/httpError");
const { asyncHandler } = require("./errorHandler");

const authenticate = (req, res, next) => {
	const [scheme, token] = (req.headers.authorization || "").split(" ");
	if (scheme !== "Bearer" || !token) {
		return next(new HttpError(401, "Please sign in"));
	}
	try {
		req.user = jwt.verify(token, process.env.JWT_SECRET);
		next();
	} catch {
		next(new HttpError(401, "Your session has expired. Please sign in again."));
	}
};

const getProjectRole = async (projectId, userId) => {
	const { rows } = await pool.query(
		"SELECT role FROM public.projects_members WHERE project_id = $1 AND user_id = $2",
		[projectId, userId],
	);
	return rows[0]?.role || null;
};

const ROLES = {
	read: ["owner", "admin", "member", "viewer"],
	write: ["owner", "admin", "member"],
	manage: ["owner", "admin"],
};

/**
 * Require access to the project a request touches.
 *
 * On issue routes the project is always looked up from the issue itself. It was
 * once read from the request body first, which let a member of any project act on
 * issues in every other project by sending their own project's id.
 */
const requireAccess = (level) =>
	asyncHandler(async (req, res, next) => {
		let projectId = req.params.projectId;

		if (req.params.taskId) {
			const { rows } = await pool.query("SELECT project_id FROM public.tasks WHERE id = $1", [
				req.params.taskId,
			]);
			if (!rows[0]) throw new HttpError(404, "Issue not found");
			projectId = rows[0].project_id;
		} else if (!projectId) {
			projectId = req.body?.projectId;
		}
		if (!projectId) throw new HttpError(400, "Project ID is required");

		const role = await getProjectRole(projectId, req.user.userId);
		if (!role) throw new HttpError(403, "You are not a member of this project");
		if (!ROLES[level].includes(role)) {
			throw new HttpError(
				403,
				level === "manage"
					? "Only project owners and admins can do that"
					: "You have view-only access to this project",
			);
		}

		req.projectId = projectId;
		req.projectRole = role;
		next();
	});

module.exports = {
	authenticate,
	getProjectRole,
	canRead: requireAccess("read"),
	canWrite: requireAccess("write"),
	canManage: requireAccess("manage"),
};
