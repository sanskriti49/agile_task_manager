const express = require("express");
const router = express.Router();
const analyticsController = require("../controllers/analyticsController");
const { authenticate, requireProjectMember } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

router.use(authenticate);

router.get("/my-work", asyncHandler(analyticsController.getMyWork));

router.get(
	"/projects/:projectId/analytics",
	requireProjectMember,
	asyncHandler(analyticsController.getProjectAnalytics),
);

module.exports = router;
