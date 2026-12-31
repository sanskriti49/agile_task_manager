const jwt = require("jsonwebtoken");
const { getProjectRole } = require("../middleware/auth");
const { pool } = require("../config/db");

let io = null;
let redisClients = [];

const projectRoom = (id) => `project:${id}`;
const userRoom = (id) => `user:${id}`;

/** Sockets in a room on every instance, or just this one if Redis is not answering. */
const socketsIn = (room) =>
	io.in(room).fetchSockets().catch(() => io.local.in(room).fetchSockets());

/** Who is looking at a project. Asked of the sockets themselves, so there is no list to go stale. */
const broadcastPresence = async (projectId) => {
	const byUser = new Map();
	for (const { data } of await socketsIn(projectRoom(projectId))) byUser.set(data.user.id, data.user);
	io.to(projectRoom(projectId)).emit("presence", { projectId, users: [...byUser.values()] });
};

const connectRedis = async (url) => {
	const Redis = require("ioredis");
	const { createAdapter } = require("@socket.io/redis-adapter");
	const pub = new Redis(url, { maxRetriesPerRequest: 1 });
	const sub = pub.duplicate();
	redisClients = [pub, sub];
	let healthy = true;
	for (const client of redisClients) {
		client.on("error", (err) => {
			if (healthy) console.error("Redis unavailable, live updates stay within each instance:", err.message);
			healthy = false;
		});
		client.on("ready", () => {
			healthy = true;
		});
	}
	io.adapter(createAdapter(pub, sub, { requestsTimeout: 2000 }));
	console.log("Live updates shared between instances through Redis");
};

const init = (server) => {
	io = server;
	if (process.env.REDIS_URL) connectRedis(process.env.REDIS_URL);

	// Sockets used to join any project's room by id with no credentials at all.
	io.use(async (socket, next) => {
		try {
			const { userId } = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
			const { rows } = await pool.query(
				"SELECT id, name, avatar_url FROM public.users WHERE id = $1",
				[userId],
			);
			if (!rows[0]) throw new Error("Unknown user");
			socket.data.user = rows[0];
			next();
		} catch {
			next(new Error("unauthorized"));
		}
	});

	io.on("connection", (socket) => {
		const { user } = socket.data;
		socket.join(userRoom(user.id));

		const leave = () => {
			const { projectId } = socket.data;
			if (!projectId) return;
			socket.data.projectId = null;
			socket.leave(projectRoom(projectId));
			broadcastPresence(projectId).catch(() => {});
		};

		socket.on("join_project", async (projectId) => {
			try {
				if (typeof projectId !== "string" || !(await getProjectRole(projectId, user.id))) return;
				if (!socket.connected) return;
				if (socket.data.projectId !== projectId) leave();
				socket.data.projectId = projectId;
				await socket.join(projectRoom(projectId));
				await broadcastPresence(projectId);
			} catch {
				// Not a valid id, or the database is away; the client retries on reconnect.
			}
		});
		socket.on("leave_project", leave);
		socket.on("disconnect", leave);
	});
};

const emitToProject = (projectId, event, payload = {}) =>
	io?.to(projectRoom(projectId)).emit(event, { projectId, ...payload });

const emitToUser = (userId, event, payload = {}) => io?.to(userRoom(userId)).emit(event, payload);

/** Cut someone's live feed of a project they were removed from, on every instance. */
const evict = (projectId, userId) => io?.in(userRoom(userId)).socketsLeave(projectRoom(projectId));

const close = async () => {
	await io?.close();
	for (const client of redisClients) client.disconnect();
};

module.exports = { init, close, emitToProject, emitToUser, evict };
