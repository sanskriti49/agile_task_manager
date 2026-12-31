const express = require("express");
const projects = require("../controllers/projectController");
const { authenticate } = require("../middleware/auth");
const { asyncHandler: h } = require("../middleware/errorHandler");

const router = express.Router();

// Readable before signing in, so the join page can say what the link is for.
router.get("/:token", h(projects.getInvite));
router.post("/:token/accept", authenticate, h(projects.acceptInvite));

module.exports = router;
