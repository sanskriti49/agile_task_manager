const express = require("express");
const mongoose = require("mongoose");
const { pool } = require("../config/db");

const router = express.Router();

/** Is this process running? Restart it if not. Deliberately checks nothing else. */
router.get("/live", (_req, res) => res.json({ status: "OK" }));

/**
 * Can it serve requests? Only PostgreSQL decides that. MongoDB and Redis are
 * reported but optional: without them the app degrades rather than stops.
 */
router.get("/health", async (_req, res) => {
	const started = Date.now();
	let postgresql;
	let outbox = null;
	try {
		const { rows } = await pool.query(
			`SELECT COUNT(*)::INT AS waiting, COUNT(*) FILTER (WHERE attempts > 0)::INT AS retrying FROM public.outbox`,
		);
		postgresql = { status: "healthy", latencyMs: Date.now() - started };
		outbox = rows[0];
	} catch (err) {
		console.error("Health check:", err.message);
		postgresql = { status: "unhealthy" };
	}
	const healthy = postgresql.status === "healthy";
	res.status(healthy ? 200 : 503).json({
		status: healthy ? "OK" : "DEGRADED",
		uptimeSeconds: Math.floor(process.uptime()),
		services: {
			postgresql,
			mongodb: { status: mongoose.connection.readyState === 1 ? "connected" : "not connected" },
		},
		outbox,
	});
});

module.exports = router;
