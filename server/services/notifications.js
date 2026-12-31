const { enqueue, registerHandler } = require("./outbox");
const { emitToUser } = require("./realtime");

/** Notify people, skipping whoever caused it, as part of `db`'s transaction. */
const notify = async (db, { userIds, ...rest }) => {
	const recipients = [...new Set(userIds)].filter((id) => id && id !== rest.actorId);
	if (recipients.length > 0) await enqueue(db, "notify", { recipients, ...rest });
};

registerHandler("notify", async (db, n, event) => {
	// Someone removed from the project meanwhile should not hear about it.
	const { rows } = await db.query(
		`INSERT INTO public.notifications (user_id, actor_id, project_id, task_id, type, title, message, created_at)
		 SELECT pm.user_id, $2, $3, $4, $5, $6, $7, $8 FROM public.projects_members pm
		 WHERE pm.project_id = $3 AND pm.user_id = ANY($1::UUID[])
		 RETURNING user_id`,
		[
			n.recipients,
			n.actorId || null,
			n.projectId,
			n.taskId || null,
			n.type,
			n.title.slice(0, 255),
			n.message,
			event.created_at,
		],
	);
	return () => rows.forEach((r) => emitToUser(r.user_id, "notification"));
});

module.exports = { notify };
