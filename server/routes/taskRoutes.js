const express = require("express");
const router = express.Router();
const taskController = require("../controllers/taskController");
const { authenticate, requireProjectMember } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

router.use(authenticate);

router.post(
	"/",
	requireProjectMember,
	asyncHandler(taskController.createTicket),
);

router.get(
	"/:taskId",
	requireProjectMember,
	asyncHandler(taskController.getTaskById),
);

router.patch(
	"/:taskId",
	requireProjectMember,
	asyncHandler(taskController.updateTicket),
);

router.delete(
	"/:taskId",
	requireProjectMember,
	asyncHandler(taskController.deleteTicket),
);

router.patch(
	"/:taskId/move",
	requireProjectMember,
	asyncHandler(taskController.moveTask),
);

router.post(
	"/:taskId/comments",
	requireProjectMember,
	asyncHandler(taskController.addComment),
);

router.post(
	"/:taskId/subtasks",
	requireProjectMember,
	asyncHandler(taskController.addSubtask),
);

router.patch(
	"/:taskId/subtasks/:subtaskId",
	requireProjectMember,
	asyncHandler(taskController.updateSubtask),
);

router.delete(
	"/:taskId/subtasks/:subtaskId",
	requireProjectMember,
	asyncHandler(taskController.deleteSubtask),
);

router.post(
	"/:taskId/dependencies",
	requireProjectMember,
	asyncHandler(taskController.addDependency),
);

router.delete(
	"/:taskId/dependencies/:dependencyId",
	requireProjectMember,
	asyncHandler(taskController.removeDependency),
);

module.exports = router;
