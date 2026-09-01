const express = require("express");
const router = express.Router();
const webhookController = require("../controllers/webhookController");
const { authenticate, requireProjectMember } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

// Public endpoint for GitHub/GitLab webhooks
router.post("/git", asyncHandler(webhookController.handleGitWebhook));

// Authenticated helper endpoint for UI/CLI manual commit simulation
router.post(
	"/tasks/:taskId/commits",
	authenticate,
	requireProjectMember,
	asyncHandler(webhookController.simulateCommitLink),
);

module.exports = router;
