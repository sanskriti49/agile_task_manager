const crypto = require("node:crypto");

// Tests write freely, so they never fall back to the database in .env.
if (!process.env.TEST_DATABASE_URL) {
	console.error("Set TEST_DATABASE_URL to an empty PostgreSQL database to run the tests.");
	process.exit(1);
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
// Never reach real cloud storage or MongoDB from a test.
for (const name of ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "MONGO_URI", "REDIS_URL"]) process.env[name] = "";

process.env.JWT_SECRET ||= "test-secret";
process.env.AUTH_RATE_LIMIT ||= "10000";
process.env.API_RATE_LIMIT ||= "100000";
process.env.UPLOAD_DIR ||= require("node:path").join(require("node:os").tmpdir(), "flux-test-uploads");

const { server, startServer, stopServer } = require("../server");
const { pool } = require("../config/db");

let baseUrl;

const start = async () => {
	await startServer(0);
	baseUrl = `http://127.0.0.1:${server.address().port}`;
	return baseUrl;
};

const request = async (method, path, { token, body, headers, raw } = {}) => {
	const res = await fetch(`${baseUrl}${path}`, {
		method,
		headers: {
			...(raw === undefined && { "Content-Type": "application/json" }),
			...(token && { Authorization: `Bearer ${token}` }),
			...headers,
		},
		body: raw ?? (body && JSON.stringify(body)),
	});
	const text = await res.text();
	let data = text;
	try {
		data = JSON.parse(text);
	} catch {
		// not JSON
	}
	return { status: res.status, data, headers: res.headers };
};

/** A signed-in client: `await user.post("/api/...", body)`. */
const createUser = async (name = "Test Person") => {
	const email = `${crypto.randomUUID()}@example.test`;
	const { data } = await request("POST", "/api/auth/signup", {
		body: { name, email, password: "correct horse" },
	});
	const { token } = data;
	const call = (method) => (path, body) => request(method, path, { token, body });
	return {
		...data.user,
		email,
		token,
		get: call("GET"),
		post: call("POST"),
		patch: call("PATCH"),
		put: call("PUT"),
		del: call("DELETE"),
	};
};

const createProject = async (user, name = "Apollo Launch") =>
	(await user.post("/api/projects", { name })).data;

const createIssue = async (user, projectId, fields = {}) =>
	(await user.post("/api/tickets", { projectId, title: "An issue", ...fields })).data;

/** Poll briefly for work the server does after responding (history, notifications). */
const eventually = async (check, ms = 2000) => {
	const deadline = Date.now() + ms;
	for (;;) {
		const result = await check();
		if (result || Date.now() > deadline) return result;
		await new Promise((r) => setTimeout(r, 25));
	}
};

module.exports = { pool, start, stop: stopServer, request, createUser, createProject, createIssue, eventually };
