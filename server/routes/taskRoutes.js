const express = require("express");
const tasks = require("../controllers/taskController");
const attachments = require("../controllers/attachmentController");
const { authenticate, canRead, canWrite } = require("../middleware/auth");
const { asyncHandler: h } = require("../middleware/errorHandler");
const { validate } = require("../middleware/validate");
const schemas = require("../utils/schemas");

const router = express.Router();
router.use(authenticate);

router.post("/", validate(schemas.createIssue), canWrite, h(tasks.createTicket));
router.get("/:taskId", canRead, h(tasks.getTaskById));
router.get("/:taskId/activity", canRead, h(tasks.getTaskActivity));
router.patch("/:taskId", canWrite, validate(schemas.updateIssue), h(tasks.updateTicket));
router.patch("/:taskId/move", canWrite, validate(schemas.moveIssue), h(tasks.moveTask));
router.delete("/:taskId", canWrite, h(tasks.deleteTicket));

router.post("/:taskId/comments", canWrite, validate(schemas.comment), h(tasks.addComment));
router.patch("/:taskId/comments/:commentId", canWrite, validate(schemas.comment), h(tasks.updateComment));
router.delete("/:taskId/comments/:commentId", canWrite, h(tasks.deleteComment));

router.post("/:taskId/subtasks", canWrite, validate(schemas.addSubtask), h(tasks.addSubtask));
router.patch("/:taskId/subtasks/:subtaskId", canWrite, validate(schemas.updateSubtask), h(tasks.updateSubtask));
router.delete("/:taskId/subtasks/:subtaskId", canWrite, h(tasks.deleteSubtask));

router.post("/:taskId/dependencies", canWrite, validate(schemas.addDependency), h(tasks.addDependency));
router.delete("/:taskId/dependencies/:dependencyId", canWrite, h(tasks.removeDependency));

router.post("/:taskId/attachments/presigned-url", canWrite, validate(schemas.presign), h(attachments.getPresignedUploadUrl));
router.post("/:taskId/attachments", canWrite, validate(schemas.recordAttachment), h(attachments.recordAttachment));
router.get("/:taskId/attachments/:attachmentId/url", canRead, h(attachments.getDownloadUrl));
router.delete("/:taskId/attachments/:attachmentId", canWrite, h(attachments.deleteAttachment));

module.exports = router;
