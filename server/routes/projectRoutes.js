const express = require("express");
const projects = require("../controllers/projectController");
const tasks = require("../controllers/taskController");
const sprintRoutes = require("./sprintRoutes");
const { authenticate, canRead, canWrite, canManage } = require("../middleware/auth");
const { asyncHandler: h } = require("../middleware/errorHandler");
const { validate } = require("../middleware/validate");
const schemas = require("../utils/schemas");

const router = express.Router();
router.use(authenticate);

router.get("/", h(projects.getUserProjects));
router.post("/", validate(schemas.createProject), h(projects.createProject));

router.get("/:projectId", canRead, h(projects.getProjectById));
router.patch("/:projectId", canManage, validate(schemas.updateProject), h(projects.updateProject));
router.delete("/:projectId", canManage, h(projects.deleteProject));

router.use("/:projectId/sprints", sprintRoutes);

router.get("/:projectId/issues", canRead, h(projects.getProjectIssues));
router.get("/:projectId/issues/by-key/:key", canRead, h(projects.getIssueByKey));
router.patch("/:projectId/issues/bulk", canWrite, validate(schemas.bulkUpdate), h(tasks.bulkUpdate));
router.post("/:projectId/issues/bulk-delete", canWrite, validate(schemas.bulkDelete), h(tasks.bulkDelete));

router.post("/:projectId/issues/import", canWrite, validate(schemas.importIssues), h(tasks.importIssues));
router.get("/:projectId/issues/export", canRead, h(projects.exportIssues));

router.put("/:projectId/wip-limits", canManage, validate(schemas.wipLimit), h(projects.setWipLimits));

router.post("/:projectId/members", canManage, validate(schemas.addMember), h(projects.addProjectMember));
router.patch("/:projectId/members/:userId", canManage, validate(schemas.memberRole), h(projects.updateMemberRole));
// Anyone may remove themselves; the controller checks the rest.
router.delete("/:projectId/members/:userId", canRead, h(projects.removeProjectMember));

router.get("/:projectId/invites", canManage, h(projects.listInvites));
router.post("/:projectId/invites", canManage, validate(schemas.invite), h(projects.createInvite));
router.delete("/:projectId/invites/:inviteId", canManage, h(projects.revokeInvite));

router.get("/:projectId/webhook", canManage, h(projects.getWebhook));
router.post("/:projectId/webhook", canManage, h(projects.rotateWebhook));

module.exports = router;
