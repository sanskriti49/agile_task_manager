const { HttpError } = require("../utils/httpError");

const asyncHandler = (fn) => (req, res, next) => {
	Promise.resolve(fn(req, res, next)).catch(next);
};

// Database errors that are the caller's fault rather than ours.
const PG_ERRORS = {
	"22P02": [400, "Invalid identifier or value"],
	"22001": [400, "One of the values is too long"],
	"23503": [400, "That refers to something that no longer exists"],
	"23505": [409, "That already exists"],
	"23514": [400, "Invalid value"],
};

const errorHandler = (err, req, res, _next) => {
	if (err instanceof HttpError) {
		return res.status(err.statusCode).json({ message: err.message });
	}
	if (PG_ERRORS[err.code]) {
		const [status, message] = PG_ERRORS[err.code];
		return res.status(status).json({ message });
	}
	// Errors raised by Express middleware (bad JSON, body too large).
	if (err.expose && err.status < 500) {
		return res.status(err.status).json({ message: err.message });
	}

	// The path only: query strings can carry signed file tokens.
	console.error(`[${req.id}] ${req.method} ${req.baseUrl}${req.path}`, err.stack || err);
	res.status(500).json({
		message: "Something went wrong on our side. Please try again.",
		requestId: req.id,
		...(process.env.NODE_ENV === "development" && { detail: err.message }),
	});
};

module.exports = { asyncHandler, errorHandler };
