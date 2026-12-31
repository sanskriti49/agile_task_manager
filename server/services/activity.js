const { pool } = require("../config/db");
const { isMongoReady } = require("../config/mongo");
const ActivityLog = require("../models/ActivityLog");
const { enqueue, registerHandler } = require("./outbox");

/** Record history as part of `db`'s transaction. Delivered by the outbox. */
const logActivity = (db, entry) => enqueue(db, "activity", entry);

registerHandler("activity", async (db, entry, event) => {
	if (isMongoReady()) {
		const { projectId, taskId = null, userId = null, userName, action, message, oldValue, newValue } = entry;
		await ActivityLog.updateOne(
			{ _id: event.event_id },
			{
				$setOnInsert: {
					projectId,
					taskId,
					userId,
					userName,
					action,
					message,
					oldValue,
					newValue,
					createdAt: event.created_at,
				},
			},
			{ upsert: true, timestamps: false },
		);
		return;
	}
	await db.query(
		`INSERT INTO public.activity_log
			(project_id, task_id, user_id, user_name, action, message, old_value, new_value, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
		[
			entry.projectId,
			entry.taskId || null,
			entry.userId || null,
			entry.userName,
			entry.action,
			entry.message,
			entry.oldValue === undefined ? null : JSON.stringify(entry.oldValue),
			entry.newValue === undefined ? null : JSON.stringify(entry.newValue),
			event.created_at,
		],
	);
});

/**
 * Newest-first history for a project or one issue. Reads both stores, since
 * either may hold entries depending on which was up at the time.
 */
const readActivity = async ({ projectId, taskId, before, limit }) => {
	const cutoff = before ? new Date(before) : new Date();

	const fromPostgres = pool
		.query(
			`SELECT 'pg-' || id AS id, task_id, user_id, user_name, action, message, created_at
			 FROM public.activity_log
			 WHERE project_id = $1 AND ($2::UUID IS NULL OR task_id = $2) AND created_at < $3
			 ORDER BY created_at DESC, id DESC LIMIT $4`,
			[projectId, taskId || null, cutoff, limit],
		)
		.then((r) => r.rows);

	const fromMongo = isMongoReady()
		? ActivityLog.find({ projectId, ...(taskId && { taskId }), createdAt: { $lt: cutoff } })
				.sort({ createdAt: -1 })
				.limit(limit)
				.lean()
				.then((logs) =>
					logs.map((l) => ({
						id: String(l._id),
						task_id: l.taskId,
						user_id: l.userId,
						user_name: l.userName,
						action: l.action,
						message: l.message,
						created_at: l.createdAt,
					})),
				)
				.catch(() => [])
		: [];

	const [pg, mongo] = await Promise.all([fromPostgres, fromMongo]);
	return [...pg, ...mongo]
		.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
		.slice(0, limit);
};

module.exports = { logActivity, readActivity };
