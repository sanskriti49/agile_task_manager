const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { io } = require("socket.io-client");
const h = require("./helpers");

const REDIS = process.env.TEST_REDIS_URL;

const startInstance = () =>
	new Promise((resolve, reject) => {
		const child = spawn(process.execPath, [path.join(__dirname, "../server.js")], {
			env: { ...process.env, REDIS_URL: REDIS, PORT: "0" },
		});
		let output = "";
		const read = (chunk) => {
			output += chunk;
			const port = /listening on port (\d+)/.exec(output)?.[1];
			if (port) resolve({ child, url: `http://127.0.0.1:${port}` });
		};
		child.stdout.on("data", read);
		child.stderr.on("data", read);
		child.on("exit", () => reject(new Error(`Instance exited early:\n${output}`)));
	});

test("two instances share live updates and presence", { skip: !REDIS && "TEST_REDIS_URL is not set" }, async () => {
	const instances = await Promise.all([startInstance(), startInstance()]);
	const sockets = [];
	try {
		const call = async (url, method, route, token, body) =>
			(
				await fetch(`${url}/api${route}`, {
					method,
					headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
					body: JSON.stringify(body),
				})
			).json();
		const [a, b] = instances.map((i) => i.url);
		const signup = (name) =>
			call(a, "POST", "/auth/signup", null, { name, email: `${name}${Date.now()}@example.test`, password: "long enough" });
		const [ann, bob] = [await signup("Ann"), await signup("Bob")];
		const project = await call(a, "POST", "/projects", ann.token, { name: "Shared Board" });
		await call(b, "POST", `/projects/${project.id}/members`, ann.token, { email: bob.user.email });

		const connect = (url, token) => {
			const socket = io(url, { auth: { token }, transports: ["websocket"] });
			sockets.push(socket);
			const state = { updates: [], people: [] };
			socket.on("connect", () => socket.emit("join_project", project.id));
			socket.on("issues:updated", (e) => state.updates.push(...e.issues));
			socket.on("presence", (e) => {
				state.people = e.users.map((u) => u.name).sort();
			});
			return state;
		};
		const annView = connect(a, ann.token);
		const bobView = connect(b, bob.token);
		await h.eventually(() => annView.people.length === 2 && bobView.people.length === 2, 5000);
		assert.deepEqual([annView.people, bobView.people], [["Ann", "Bob"], ["Ann", "Bob"]]);

		await call(a, "POST", "/tickets", ann.token, { projectId: project.id, title: "Seen everywhere" });
		await h.eventually(() => bobView.updates.length);
		assert.equal(bobView.updates[0]?.title, "Seen everywhere");
	} finally {
		for (const socket of sockets) socket.close();
		await Promise.all(
			instances.map(
				({ child }) =>
					new Promise((resolve) => {
						child.removeAllListeners("exit");
						child.on("exit", resolve);
						child.kill("SIGTERM");
					}),
			),
		);
		await h.pool.end();
	}
});
