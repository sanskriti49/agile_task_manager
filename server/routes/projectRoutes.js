const express = require("express");
const router = express.Router();
const projectController = require("../controllers/projectController");
const sprintRoutes = require("./sprintRoutes");
const { authenticate, requireProjectMember } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

router.use(authenticate);

router.get("/users/search", asyncHandler(projectController.searchAllUsers));

router.use("/:projectId/sprints", sprintRoutes);

router
	.route("/")
	.get(asyncHandler(projectController.getUserProjects))
	.post(asyncHandler(projectController.createProject));

router
	.route("/:projectId")
	.get(requireProjectMember, asyncHandler(projectController.getProjectById))
	.patch(requireProjectMember, asyncHandler(projectController.updateProject))
	.delete(requireProjectMember, asyncHandler(projectController.deleteProject));

router.post(
	"/:projectId/members",
	requireProjectMember,
	asyncHandler(projectController.addProjectMember),
);

router
	.route("/:projectId/members/:userId")
	.patch(requireProjectMember, asyncHandler(projectController.updateMemberRole))
	.delete(requireProjectMember, asyncHandler(projectController.removeProjectMember));

router.put(
	"/:projectId/wip-limits",
	requireProjectMember,
	asyncHandler(projectController.setWipLimits),
);

module.exports = router;
