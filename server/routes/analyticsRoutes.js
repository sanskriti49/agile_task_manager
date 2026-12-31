const express = require("express");
const router = express.Router();
const analyticsController = require("../controllers/analyticsController");
const { authenticate, canRead } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

router.use(authenticate);

router.get("/my-work", asyncHandler(analyticsController.getMyWork));

router.get(
	"/projects/:projectId/analytics",
	canRead,
	asyncHandler(analyticsController.getProjectAnalytics),
);

router.get("/projects/:projectId/standup", canRead, asyncHandler(analyticsController.getStandup));

module.exports = router;
