const express = require("express");
const router = express.Router();
const { pool } = require("../config/db");
const mongoose = require("mongoose");
const os = require("os");

const startTime = Date.now();

router.get("/health", async (req, res) => {
	const dbStart = Date.now();
	let postgresStatus = "healthy";
	let postgresLatencyMs = 0;

	try {
		await pool.query("SELECT 1");
		postgresLatencyMs = Date.now() - dbStart;
	} catch (err) {
		postgresStatus = `unhealthy: ${err.message}`;
	}

	const mongoState = mongoose.connection.readyState;
	const mongoStatusMap = {
		0: "disconnected",
		1: "connected",
		2: "connecting",
		3: "disconnecting",
	};
	const mongoStatus = mongoStatusMap[mongoState] || "unknown";

	const isHealthy = postgresStatus === "healthy";

	const payload = {
		status: isHealthy ? "OK" : "DEGRADED",
		timestamp: new Date().toISOString(),
		uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
		environment: process.env.NODE_ENV || "development",
		version: "2.1.0",
		services: {
			postgresql: {
				status: postgresStatus,
				latencyMs: postgresLatencyMs,
			},
			mongodb: {
				status: mongoStatus,
			},
		},
		system: {
			nodeVersion: process.version,
			platform: process.platform,
			memoryUsageMb: {
				rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
				heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
				heapTotal: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
			},
			loadAvg: os.loadavg(),
			freeMemoryMb: Math.round(os.freemem() / 1024 / 1024),
		},
	};

	res.status(isHealthy ? 200 : 503).json(payload);
});

module.exports = router;
