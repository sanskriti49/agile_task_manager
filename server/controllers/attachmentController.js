const crypto = require("crypto");
const { pool } = require("../config/db");
const { HttpError } = require("../utils/httpError");
const storage = require("../services/storage");
const { logActivity } = require("../services/activity");
const { emitToProject } = require("../services/realtime");
const { actorName } = require("../services/issues");

const keyPrefix = (projectId, taskId) => `projects/${projectId}/tasks/${taskId}/`;

const log = async (req, action, verb, fileName) => {
	const { rows } = await pool.query("SELECT task_key FROM public.tasks WHERE id = $1", [req.params.taskId]);
	await logActivity(pool, {
		projectId: req.projectId,
		taskId: req.params.taskId,
		userId: req.user.userId,
		userName: await actorName(pool, req.user.userId),
		action,
		message: `${verb} ${fileName} ${action === "ATTACHMENT_ADDED" ? "to" : "from"} ${rows[0]?.task_key}`,
	});
	emitToProject(req.projectId, "issue:detail", { taskId: req.params.taskId });
};

const findAttachment = async (req) => {
	const { rows } = await pool.query("SELECT * FROM public.task_attachments WHERE id = $1 AND task_id = $2", [
		req.params.attachmentId,
		req.params.taskId,
	]);
	if (!rows[0]) throw new HttpError(404, "Attachment not found");
	return rows[0];
};

/** 1. Hand the browser a short-lived URL to upload straight to storage. */
exports.getPresignedUploadUrl = async (req, res) => {
	const { fileName, fileType } = req.body;
	const safeName = fileName.replace(/[^\w.-]+/g, "_").slice(-120);
	const fileKey = `${keyPrefix(req.projectId, req.params.taskId)}${crypto.randomUUID()}-${safeName}`;
	res.json({ uploadUrl: await storage.uploadUrl(fileKey, fileType), fileKey });
};

/** 2. Record it once the upload has finished. */
exports.recordAttachment = async (req, res) => {
	const { fileName, fileKey, fileSize, mimeType } = req.body;
	const { taskId } = req.params;
	// The key comes back from the browser, so check it is one issued for this
	// issue; otherwise any stored file could be claimed, read and deleted.
	if (!fileKey.startsWith(keyPrefix(req.projectId, taskId)) || fileKey.includes("..")) {
		throw new HttpError(400, "That file was not uploaded to this issue");
	}
	if (!storage.existsLocal(fileKey)) throw new HttpError(400, "The upload did not finish");

	const { rows } = await pool.query(
		`INSERT INTO public.task_attachments (task_id, file_name, file_key, file_size, mime_type, s3_url, uploaded_by)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)
		 RETURNING id, file_name, file_size, mime_type, created_at, uploaded_by`,
		[taskId, fileName, fileKey, fileSize, mimeType, storage.objectUrl(fileKey), req.user.userId],
	);
	await log(req, "ATTACHMENT_ADDED", "attached", fileName);
	res.status(201).json(rows[0]);
};

exports.getDownloadUrl = async (req, res) => {
	res.json({ url: await storage.downloadUrl(await findAttachment(req)) });
};

exports.deleteAttachment = async (req, res) => {
	const attachment = await findAttachment(req);
	await pool.query("DELETE FROM public.task_attachments WHERE id = $1", [attachment.id]);
	Promise.resolve(storage.remove(attachment.file_key)).catch((err) =>
		console.error(`Could not delete stored file ${attachment.file_key}:`, err.message),
	);
	await log(req, "ATTACHMENT_DELETED", "removed", attachment.file_name);
	res.json({ id: attachment.id });
};

// Local storage endpoints, used only when S3 is not configured.
exports.putLocalFile = async (req, res) => {
	await storage.saveLocal(req.query.token, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
	res.json({ ok: true });
};

exports.getLocalFile = async (req, res) => {
	const { file, mime, disposition } = storage.openLocal(req.query.token);
	res.set({ "Content-Type": mime, "Content-Disposition": disposition, "Cache-Control": "private, max-age=300" });
	res.sendFile(file, { dotfiles: "allow" });
};
