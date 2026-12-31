const express = require("express");
const { rateLimit } = require("express-rate-limit");
const auth = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");
const { validate } = require("../middleware/validate");
const schemas = require("../utils/schemas");

const router = express.Router();

// Slows password guessing without getting in the way of a mistyped password.
const limiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: Number(process.env.AUTH_RATE_LIMIT) || 30,
	skipSuccessfulRequests: true,
	standardHeaders: "draft-8",
	legacyHeaders: false,
	message: { message: "Too many attempts. Wait a few minutes and try again." },
});

router.post("/google", limiter, validate(schemas.google), asyncHandler(auth.googleAuth));
router.post("/signup", limiter, validate(schemas.signup), asyncHandler(auth.signup));
router.post("/login", limiter, validate(schemas.login), asyncHandler(auth.login));
router.get("/me", authenticate, asyncHandler(auth.me));
router.patch("/me", authenticate, validate(schemas.profile), asyncHandler(auth.updateMe));

module.exports = router;
