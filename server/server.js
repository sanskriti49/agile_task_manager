const http = require("http");
const path = require("path");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

const { pool, runMigrations } = require("./config/db");
const connectMongo = require("./config/mongo");
const realtime = require("./services/realtime");
const outbox = require("./services/outbox");
const { app, allowedOrigins } = require("./app");

const server = http.createServer(app);
realtime.init(new Server(server, { cors: { origin: allowedOrigins } }));

const startServer = async (port = process.env.PORT || 5000) => {
	if (!process.env.JWT_SECRET) {
		throw new Error("JWT_SECRET is not set. Copy server/.env.example to server/.env and fill it in.");
	}
	await runMigrations();
	await connectMongo();
	outbox.start();
	await new Promise((resolve) => server.listen(port, resolve));
	console.log(`Flux API listening on port ${server.address().port}`);
};

/** Stop taking work, finish what is in hand, then close connections. */
const stopServer = async () => {
	await realtime.close(); // also closes the HTTP server, once open requests finish
	await outbox.stop();
	await Promise.all([pool.end(), mongoose.disconnect()]);
};

if (require.main === module) {
	const shutdown = () => {
		setTimeout(() => process.exit(1), 10_000).unref();
		stopServer().then(
			() => process.exit(0),
			() => process.exit(1),
		);
	};
	process.on("SIGTERM", shutdown);
	process.on("SIGINT", shutdown);
	startServer().catch((err) => {
		console.error("Failed to start:", err.message);
		process.exit(1);
	});
}

module.exports = { app, server, startServer, stopServer };
