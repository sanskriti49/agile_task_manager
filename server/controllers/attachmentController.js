const { pool } = require("../config/db");
const { generatePresignedUploadUrl, s3Client, bucketName } = require("../config/s3");
const { DeleteObjectCommand } = require("@aws-sdk/client-s3");
const ActivityLog = require("../models/ActivityLog");
const crypto = require("crypto");

/**
 * 1. Request a presigned URL to upload a file directly to S3
 */
exports.getPresignedUploadUrl = async (req, res) => {
	try {
		const { taskId } = req.params;
		const { fileName, fileType, fileSize } = req.body;

		if (!fileName) {
			return res.status(400).json({ message: "fileName is required" });
		}

		// Verify task exists
		const taskCheck = await pool.query(
			"SELECT id, project_id, task_key FROM public.tasks WHERE id = $1",
			[taskId]
		);
		if (taskCheck.rows.length === 0) {
			return res.status(404).json({ message: "Task not found" });
		}

		const task = taskCheck.rows[0];
		const uniqueSuffix = crypto.randomBytes(6).toString("hex");
		const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
		const fileKey = `projects/${task.project_id}/tasks/${task.task_key || taskId}/${Date.now()}-${uniqueSuffix}-${sanitizedFileName}`;

		const { uploadUrl, fileUrl, isMock } = await generatePresignedUploadUrl({
			key: fileKey,
			contentType: fileType || "application/octet-stream",
			expiresIn: 600,
		});

		res.status(200).json({
			uploadUrl,
			fileUrl,
			fileKey,
			fileName: sanitizedFileName,
			isMock,
		});
	} catch (error) {
		console.error("Error generating presigned URL:", error);
		res.status(500).json({ message: "Failed to generate presigned upload URL", error: error.message });
	}
};

/**
 * 2. Record uploaded attachment in Postgres once S3 upload completes
 */
exports.recordAttachment = async (req, res) => {
	try {
		const { taskId } = req.params;
		const { fileName, fileKey, fileSize, mimeType, s3Url } = req.body;
		const userId = req.user.userId;

		if (!fileName || !fileKey || !s3Url) {
			return res.status(400).json({ message: "fileName, fileKey, and s3Url are required" });
		}

		const insertRes = await pool.query(
			`INSERT INTO public.task_attachments 
                (task_id, file_name, file_key, file_size, mime_type, s3_url, uploaded_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
			[taskId, fileName, fileKey, fileSize || 0, mimeType || "application/octet-stream", s3Url, userId]
		);

		const attachment = insertRes.rows[0];

		// Log activity in Mongo
		const taskRes = await pool.query("SELECT project_id, title FROM public.tasks WHERE id = $1", [taskId]);
		if (taskRes.rows.length > 0) {
			try {
				await ActivityLog.create({
					workspaceId: taskRes.rows[0].project_id,
					userId,
					userName: req.user.name || "User",
					action: "ATTACHED_FILE",
					target: `Attached "${fileName}" to "${taskRes.rows[0].title}"`,
					metadata: { taskId, attachmentId: attachment.id, fileName, fileSize },
				});
			} catch (logErr) {}

			// Emit live socket event
			const io = req.app.get("io");
			if (io) {
				io.to(taskRes.rows[0].project_id).emit("task_attachment_added", {
					taskId,
					attachment,
				});
			}
		}

		res.status(201).json(attachment);
	} catch (error) {
		console.error("Error recording attachment:", error);
		res.status(500).json({ message: "Failed to record attachment", error: error.message });
	}
};

/**
 * 3. List attachments for a task
 */
exports.getTaskAttachments = async (req, res) => {
	try {
		const { taskId } = req.params;
		const result = await pool.query(
			`SELECT a.*, u.name AS uploader_name, u.avatar_url AS uploader_avatar
             FROM public.task_attachments a
             LEFT JOIN public.users u ON a.uploaded_by = u.id
             WHERE a.task_id = $1
             ORDER BY a.created_at DESC`,
			[taskId]
		);
		res.status(200).json(result.rows);
	} catch (error) {
		console.error("Error fetching attachments:", error);
		res.status(500).json({ message: "Failed to fetch attachments" });
	}
};

/**
 * 4. Delete attachment
 */
exports.deleteAttachment = async (req, res) => {
	try {
		const { attachmentId } = req.params;

		const findRes = await pool.query(
			"SELECT * FROM public.task_attachments WHERE id = $1",
			[attachmentId]
		);

		if (findRes.rows.length === 0) {
			return res.status(404).json({ message: "Attachment not found" });
		}

		const attachment = findRes.rows[0];

		// Try delete from S3 if configured
		if (s3Client && attachment.file_key) {
			try {
				await s3Client.send(
					new DeleteObjectCommand({
						Bucket: bucketName,
						Key: attachment.file_key,
					})
				);
			} catch (s3Err) {
				console.warn("S3 delete warning:", s3Err.message);
			}
		}

		await pool.query("DELETE FROM public.task_attachments WHERE id = $1", [attachmentId]);

		res.status(200).json({ message: "Attachment deleted successfully", attachmentId });
	} catch (error) {
		console.error("Error deleting attachment:", error);
		res.status(500).json({ message: "Failed to delete attachment" });
	}
};
