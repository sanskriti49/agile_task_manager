const express = require("express");
const sprints = require("../controllers/sprintController");
const { canRead, canWrite } = require("../middleware/auth");
const { asyncHandler: h } = require("../middleware/errorHandler");
const { validate } = require("../middleware/validate");
const schemas = require("../utils/schemas");

// Mounted under /projects/:projectId, which has already authenticated.
const router = express.Router({ mergeParams: true });

router.get("/", canRead, h(sprints.getProjectSprints));
router.post("/", canWrite, validate(schemas.createSprint), h(sprints.createSprint));
router.patch("/:sprintId", canWrite, validate(schemas.updateSprint), h(sprints.updateSprint));
router.delete("/:sprintId", canWrite, h(sprints.deleteSprint));
router.patch("/:sprintId/start", canWrite, validate(schemas.updateSprint), h(sprints.startSprint));
router.patch("/:sprintId/complete", canWrite, validate(schemas.completeSprint), h(sprints.completeSprint));
router.get("/:sprintId/burndown", canRead, h(sprints.getSprintBurndown));

module.exports = router;
