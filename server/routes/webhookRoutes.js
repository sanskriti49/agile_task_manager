const express = require("express");
const webhooks = require("../controllers/webhookController");
const { asyncHandler: h } = require("../middleware/errorHandler");

const router = express.Router();

// Called by GitHub or GitLab, and authenticated by the project's webhook secret.
router.post("/git/:projectId", h(webhooks.handleGitWebhook));

module.exports = router;
