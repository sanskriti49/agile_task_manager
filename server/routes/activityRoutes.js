const express = require("express");
const router = express.Router();
const activityController = require("../controllers/activityController");
const { authenticate, canRead } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

router.use(authenticate);

router.get(
	"/:projectId",
	canRead,
	asyncHandler(activityController.getProjectActivities),
);

module.exports = router;
