const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { asyncHandler, errorHandler } = require("./middleware/errorHandler");
const attachments = require("./controllers/attachmentController");
const { MAX_FILE_BYTES } = require("./services/storage");

/** Comma-separated origins, or every origin when unset. Auth is by bearer token, not cookie. */
const allowedOrigins = process.env.CORS_ORIGIN?.split(",").map((o) => o.trim().replace(/\/+$/, "")) || "*";

const app = express();
app.set("trust proxy", 1);

// Every response carries an id that also appears in the error log, so a report
// of "it broke" can be matched to what happened.
app.use((req, res, next) => {
	req.id = crypto.randomUUID();
	res.set("X-Request-Id", req.id);
	next();
});
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: allowedOrigins }));
app.use(
	express.json({
		limit: "2mb",
		// Webhook signatures cover the exact bytes received.
		verify: (req, _res, buffer) => {
			if (req.originalUrl.startsWith("/api/webhooks/")) req.rawBody = buffer;
		},
	}),
);

// Health checks come first: a busy or rate-limited instance is still alive.
app.use("/api", require("./routes/healthRoutes"));

// Far above what a person can do by hand; stops a script stuck in a loop.
app.use(
	"/api",
	rateLimit({
		windowMs: 60 * 1000,
		limit: Number(process.env.API_RATE_LIMIT) || 600,
		standardHeaders: "draft-8",
		legacyHeaders: false,
		message: { message: "Too many requests. Slow down and try again in a minute." },
	}),
);

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/tickets", require("./routes/taskRoutes"));
app.use("/api/projects", require("./routes/projectRoutes"));
app.use("/api/invites", require("./routes/inviteRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/search", require("./routes/searchRoutes"));
app.use("/api/activity-logs", require("./routes/activityRoutes"));
app.use("/api/webhooks", require("./routes/webhookRoutes"));
app.get("/api/files", asyncHandler(attachments.getLocalFile));
app.put(
	"/api/files",
	express.raw({ type: () => true, limit: MAX_FILE_BYTES }),
	asyncHandler(attachments.putLocalFile),
);

app.use("/api", (_req, res) => res.status(404).json({ message: "Not found" }));
app.use(errorHandler);

module.exports = { app, allowedOrigins };
