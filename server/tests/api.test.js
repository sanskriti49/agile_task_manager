const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { io } = require("socket.io-client");
const h = require("./helpers");
const { withTransaction } = require("../config/db");
const { fetchIssues, updateRow } = require("../services/issues");

let base;
let owner;
let member;
let viewer;
let outsider;
let project;

before(async () => {
	base = await h.start();
	owner = await h.createUser("Ona Owner");
	member = await h.createUser("Mel Member");
	viewer = await h.createUser("Vic Viewer");
	outsider = await h.createUser("Otto Outsider");
	project = await h.createProject(owner);
	await owner.post(`/api/projects/${project.id}/members`, { email: member.email });
	await owner.post(`/api/projects/${project.id}/members`, { email: viewer.email, role: "viewer" });
});

after(h.stop);

const issuesOf = async (p = project) => (await owner.get(`/api/projects/${p.id}/issues`)).data;

describe("authentication", () => {
	test("signs up, signs in, and never returns the password hash", async () => {
		const email = `${crypto.randomUUID()}@example.test`;
		const signup = await h.request("POST", "/api/auth/signup", {
			body: { name: "New", email: email.toUpperCase(), password: "long enough" },
		});
		assert.equal(signup.status, 201);
		const login = await h.request("POST", "/api/auth/login", { body: { email, password: "long enough" } });
		assert.equal(login.status, 200);
		assert.deepEqual(Object.keys(login.data.user).sort(), ["avatar_url", "email", "id", "name"]);
	});

	test("rejects bad credentials, short passwords and duplicate emails", async () => {
		const login = await h.request("POST", "/api/auth/login", { body: { email: owner.email, password: "nope" } });
		assert.equal(login.status, 401);
		const short = await h.request("POST", "/api/auth/signup", { body: { name: "A", email: "a@b.co", password: "123" } });
		assert.equal(short.status, 400);
		const dupe = await h.request("POST", "/api/auth/signup", {
			body: { name: "A", email: owner.email, password: "long enough" },
		});
		assert.equal(dupe.status, 409);
	});

	test("rejects missing and forged tokens", async () => {
		assert.equal((await h.request("GET", "/api/projects")).status, 401);
		assert.equal((await h.request("GET", "/api/projects", { token: "x.y.z" })).status, 401);
	});
});

describe("permissions", () => {
	test("an outsider cannot reach an issue by naming their own project", async () => {
		const own = await h.createProject(outsider, "Decoy");
		const issue = await h.createIssue(owner, project.id);
		const attempts = await Promise.all([
			outsider.get(`/api/tickets/${issue.id}?projectId=${own.id}`),
			outsider.patch(`/api/tickets/${issue.id}`, { projectId: own.id, title: "Hijacked" }),
			outsider.patch(`/api/tickets/${issue.id}/move`, { projectId: own.id, status: "done" }),
			outsider.post(`/api/tickets/${issue.id}/comments`, { projectId: own.id, body: "hi" }),
			outsider.del(`/api/tickets/${issue.id}?projectId=${own.id}`),
			outsider.patch(`/api/projects/${own.id}/issues/bulk`, { ids: [issue.id], patch: { status: "done" } }),
		]);
		assert.deepEqual(attempts.map((r) => r.status), [403, 403, 403, 403, 403, 404]);
		const { data } = await owner.get(`/api/tickets/${issue.id}`);
		assert.equal(data.title, "An issue");
		assert.equal(data.status, "todo");
	});

	test("viewers can read but not change anything", async () => {
		const issue = await h.createIssue(owner, project.id);
		assert.equal((await viewer.get(`/api/tickets/${issue.id}`)).status, 200);
		assert.equal((await viewer.patch(`/api/tickets/${issue.id}`, { title: "No" })).status, 403);
		assert.equal((await viewer.post("/api/tickets", { projectId: project.id, title: "No" })).status, 403);
		assert.equal((await viewer.post(`/api/projects/${project.id}/sprints`, {})).status, 403);
	});

	test("members cannot promote themselves, remove others or delete the project", async () => {
		const path = `/api/projects/${project.id}`;
		assert.equal((await member.patch(`${path}/members/${member.id}`, { role: "admin" })).status, 403);
		assert.equal((await member.del(`${path}/members/${viewer.id}`)).status, 403);
		assert.equal((await member.del(path)).status, 403);
		assert.equal((await owner.patch(`${path}/members/${member.id}`, { role: "owner" })).status, 400);
	});

	test("live updates require membership", async () => {
		const connect = (token) =>
			new Promise((resolve) => {
				const socket = io(base, { auth: { token }, transports: ["websocket"], reconnection: false });
				socket.on("connect", () => resolve(socket));
				socket.on("connect_error", () => resolve(null));
			});
		assert.equal(await connect("forged"), null);

		const [mine, theirs] = await Promise.all([connect(member.token), connect(outsider.token)]);
		const seen = { mine: [], theirs: [] };
		mine.on("issues:updated", (e) => seen.mine.push(e));
		theirs.on("issues:updated", (e) => seen.theirs.push(e));
		const joined = new Promise((r) => mine.once("presence", r));
		mine.emit("join_project", project.id);
		theirs.emit("join_project", project.id);
		await joined;
		await h.createIssue(owner, project.id, { title: "Broadcast me" });
		await h.eventually(() => seen.mine.length);
		assert.equal(seen.mine[0].issues[0].title, "Broadcast me");
		assert.equal(seen.theirs.length, 0);
		mine.close();
		theirs.close();
	});
});

describe("projects", () => {
	test("deleting a project removes everything in it", async () => {
		const p = await h.createProject(owner, "Short Lived");
		const issue = await h.createIssue(owner, p.id);
		await owner.post(`/api/tickets/${issue.id}/comments`, { body: "Bye" });
		assert.equal((await owner.del(`/api/projects/${p.id}`)).status, 200);
		assert.equal((await owner.get(`/api/tickets/${issue.id}`)).status, 404);
	});

	test("changing the key renames existing issues", async () => {
		const p = await h.createProject(owner, "Rename Me");
		const issue = await h.createIssue(owner, p.id);
		assert.match(issue.task_key, /^RM-\d+$/);
		await owner.patch(`/api/projects/${p.id}`, { key: "new" });
		assert.equal((await owner.get(`/api/tickets/${issue.id}`)).data.task_key, issue.task_key.replace("RM", "NEW"));
	});

	test("an invite link adds whoever opens it, until it is revoked", async () => {
		const guest = await h.createUser("Gus Guest");
		const { data: invite } = await owner.post(`/api/projects/${project.id}/invites`, { role: "member" });
		assert.equal((await member.post(`/api/projects/${project.id}/invites`, {})).status, 403);
		const preview = await h.request("GET", `/api/invites/${invite.token}`);
		assert.equal(preview.data.project_name, project.name);
		assert.equal((await guest.post(`/api/invites/${invite.token}/accept`)).status, 200);
		assert.equal((await guest.get(`/api/projects/${project.id}`)).data.role, "member");
		await owner.del(`/api/projects/${project.id}/invites/${invite.id}`);
		assert.equal((await outsider.post(`/api/invites/${invite.token}/accept`)).status, 404);
	});
});

describe("issues", () => {
	test("keys are never reused, even after a delete or when created at once", async () => {
		const p = await h.createProject(owner, "Key Check");
		const first = await h.createIssue(owner, p.id);
		await owner.del(`/api/tickets/${first.id}`);
		const made = await Promise.all(Array.from({ length: 10 }, () => h.createIssue(owner, p.id)));
		const keys = new Set([first, ...made].map((i) => i.task_key));
		assert.equal(keys.size, 11);
	});

	test("a field can be set and cleared, and other fields are untouched", async () => {
		const issue = await h.createIssue(owner, project.id, {
			priority: "high",
			assigned_to: member.id,
			due_date: "2030-03-31",
			story_points: 5,
		});
		assert.equal(issue.due_date, "2030-03-31");
		assert.equal(issue.assignee_name, "Mel Member");
		const { data } = await owner.patch(`/api/tickets/${issue.id}`, { assigned_to: null, due_date: null });
		assert.equal(data.assigned_to, null);
		assert.equal(data.due_date, null);
		assert.equal(data.priority, "high");
		assert.equal(data.story_points, 5);
	});

	test("rejects unknown statuses, bad ids and assignees outside the project", async () => {
		const issue = await h.createIssue(owner, project.id);
		const patch = (body) => owner.patch(`/api/tickets/${issue.id}`, body).then((r) => r.status);
		assert.equal(await patch({ status: "in_progress" }), 400);
		assert.equal(await patch({ title: "   " }), 400);
		assert.equal(await patch({ assigned_to: outsider.id }), 400);
		assert.equal((await owner.get("/api/tickets/not-an-id")).status, 400);
	});

	test("records when work starts and finishes, and reopening clears the finish", async () => {
		const issue = await h.createIssue(owner, project.id);
		const move = async (status) => (await owner.patch(`/api/tickets/${issue.id}/move`, { status })).data;
		const started = await move("inprogress");
		assert.ok(started.started_at);
		assert.equal(started.completed_at, null);
		const done = await move("done");
		assert.ok(done.completed_at);
		assert.equal(done.started_at, started.started_at);
		assert.equal((await move("todo")).completed_at, null);
	});

	test("dragging sets a lasting order", async () => {
		const p = await h.createProject(owner, "Ranking");
		const made = [];
		for (const title of ["a", "b", "c"]) made.push(await h.createIssue(owner, p.id, { title }));
		const order = async () => (await issuesOf(p)).map((i) => i.title).join("");
		assert.equal(await order(), "abc");
		await owner.patch(`/api/tickets/${made[2].id}/move`, { beforeId: made[0].id });
		assert.equal(await order(), "cab");
		await owner.patch(`/api/tickets/${made[2].id}/move`, { afterId: made[0].id });
		assert.equal(await order(), "acb");
		// Splitting the same gap repeatedly runs out of room and has to re-space.
		// That changes every rank, so open boards are told to fetch them again.
		const socket = io(base, { auth: { token: owner.token }, transports: ["websocket"] });
		let refreshes = 0;
		socket.on("issues:refresh", () => refreshes++);
		const joined = new Promise((r) => socket.once("presence", r));
		socket.emit("join_project", p.id);
		await joined;
		for (let i = 0; i < 40; i++) {
			const mover = made[i % 2 ? 1 : 2];
			await owner.patch(`/api/tickets/${mover.id}/move`, { afterId: made[0].id });
		}
		assert.equal(await order(), "abc");
		await h.eventually(() => refreshes > 0);
		socket.close();
		assert.ok(refreshes > 0 && refreshes < 5, `refreshed ${refreshes} times`);
	});

	test("the edit that commits last has the latest timestamp, however early it began", async () => {
		const issue = await h.createIssue(owner, project.id);
		const [early, late] = await withTransaction(async (db) => {
			await db.query("SELECT NOW()"); // fixes this transaction's idea of now
			const { data } = await owner.patch(`/api/tickets/${issue.id}`, { title: "Began later, finished first" });
			await updateRow(db, data, { title: "Began first, finished last" });
			return [(await fetchIssues(db, [issue.id]))[0], data];
		});
		assert.ok(early.updated_at.toISOString() > late.updated_at);
	});

	test("bulk edits apply to every issue or none", async () => {
		const made = [await h.createIssue(owner, project.id), await h.createIssue(owner, project.id)];
		const bulk = (ids, patch) => owner.patch(`/api/projects/${project.id}/issues/bulk`, { ids, patch });
		const ok = await bulk(made.map((i) => i.id), { priority: "urgent", assigned_to: member.id });
		assert.ok(ok.data.every((i) => i.priority === "urgent" && i.assigned_to === member.id));
		assert.equal((await bulk([made[0].id, crypto.randomUUID()], { priority: "low" })).status, 404);
		assert.equal((await owner.get(`/api/tickets/${made[0].id}`)).data.priority, "urgent");
	});

	test("sending the same create twice makes one issue", async () => {
		const id = crypto.randomUUID();
		const send = () => owner.post("/api/tickets", { projectId: project.id, id, title: "Once" });
		const [a, b] = await Promise.all([send(), send()]);
		assert.deepEqual([a.status, b.status].sort(), [200, 201]);
		assert.equal(a.data.task_key, b.data.task_key);
	});

	test("a stale description edit is refused instead of overwriting", async () => {
		const issue = await h.createIssue(owner, project.id, { description: "v1" });
		const edit = (user, description, base_description) =>
			user.patch(`/api/tickets/${issue.id}`, { description, base_description });
		assert.equal((await edit(owner, "v2 by owner", "v1")).status, 200);
		assert.equal((await edit(member, "v2 by member", "v1")).status, 409);
		assert.equal((await owner.get(`/api/tickets/${issue.id}`)).data.description, "v2 by owner");
	});

	test("imports issues, matching people it knows, and exports safely", async () => {
		const p = await h.createProject(owner, "Moving In");
		const { status, data } = await owner.post(`/api/projects/${p.id}/issues/import`, {
			issues: [
				{ title: '=HYPERLINK("x")', type: "bug", status: "done", assignee: "ona owner", tags: ["a", "b"] },
				{ title: 'Says "hi", twice', assignee: "Nobody Here" },
			],
		});
		assert.equal(status, 201);
		assert.deepEqual(data, { created: 2, unmatched: ["Nobody Here"] });
		const csv = (await owner.get(`/api/projects/${p.id}/issues/export`)).data;
		assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), "formulas are defused");
		assert.ok(csv.includes('"Says ""hi"", twice"'));
		assert.equal((await outsider.get(`/api/projects/${p.id}/issues/export`)).status, 403);
	});

	test("subtasks show up in the issue's progress", async () => {
		const issue = await h.createIssue(owner, project.id);
		const path = `/api/tickets/${issue.id}/subtasks`;
		const { data: sub } = await owner.post(path, { title: "Step one" });
		await owner.patch(`${path}/${sub.id}`, { is_completed: true });
		const { data } = await owner.get(`/api/tickets/${issue.id}`);
		assert.deepEqual([data.completed_subtasks, data.total_subtasks], [1, 1]);
	});

	test("history lists each change", async () => {
		const issue = await h.createIssue(owner, project.id);
		await owner.patch(`/api/tickets/${issue.id}`, { status: "inreview", priority: "low" });
		const lines = await h.eventually(async () => {
			const { data } = await owner.get(`/api/tickets/${issue.id}/activity`);
			return data.length >= 3 && data.map((e) => e.message);
		});
		assert.ok(lines.includes(`moved ${issue.task_key} from To do to In review`));
		assert.ok(lines.includes(`set ${issue.task_key} to low priority`));
	});
});

describe("dependencies", () => {
	test("tracks open blockers, refuses loops, and can be removed", async () => {
		const [a, b, c] = await Promise.all([1, 2, 3].map(() => h.createIssue(owner, project.id)));
		const link = (from, to, dependencyType) =>
			owner.post(`/api/tickets/${from.id}/dependencies`, { dependsOnTaskId: to.id, dependencyType });
		const first = await link(a, b, "blocks");
		assert.equal(first.status, 201);
		assert.equal((await link(c, b, "blocked_by")).status, 201);
		assert.equal((await link(c, a, "blocks")).status, 400, "a -> b -> c -> a is a loop");

		const read = async () => (await owner.get(`/api/tickets/${b.id}`)).data;
		let data = await read();
		assert.deepEqual([data.open_blockers, data.blockedBy[0].task_key, data.blocks[0].task_key], [1, a.task_key, c.task_key]);
		await owner.patch(`/api/tickets/${a.id}`, { status: "done" });
		assert.equal((await read()).open_blockers, 0);
		assert.equal((await owner.del(`/api/tickets/${b.id}/dependencies/${first.data.id}`)).status, 200);
		data = await read();
		assert.equal(data.blockedBy.length, 0);
	});

	test("cannot link across projects", async () => {
		const other = await h.createIssue(outsider, (await h.createProject(outsider, "Elsewhere")).id);
		const issue = await h.createIssue(owner, project.id);
		const res = await owner.post(`/api/tickets/${issue.id}/dependencies`, { dependsOnTaskId: other.id });
		assert.equal(res.status, 404);
	});
});

describe("comments and notifications", () => {
	test("a mention notifies the right person once", async () => {
		const issue = await h.createIssue(owner, project.id, { assigned_to: member.id });
		await owner.post(`/api/tickets/${issue.id}/comments`, { body: "@Mel can you look? cc @Vicky" });
		const mine = await h.eventually(async () => {
			const { data } = await member.get("/api/notifications");
			const found = data.notifications.filter((n) => n.task_id === issue.id && n.type !== "assignment");
			return found.length && found;
		});
		assert.deepEqual(mine.map((n) => n.type), ["mention"]);
		const { data } = await viewer.get("/api/notifications");
		assert.equal(data.notifications.some((n) => n.task_id === issue.id), false, "@Vicky is not Vic");
	});

	test("only the author can edit a comment", async () => {
		const issue = await h.createIssue(owner, project.id);
		const { data: comment } = await member.post(`/api/tickets/${issue.id}/comments`, { body: "First" });
		const path = `/api/tickets/${issue.id}/comments/${comment.id}`;
		assert.equal((await owner.patch(path, { body: "Changed" })).status, 403);
		assert.equal((await member.patch(path, { body: "Second" })).data.body, "Second");
		assert.equal((await owner.del(path)).status, 200, "owners can moderate");
	});
});

describe("sprints", () => {
	test("plans, starts, rolls over and completes", async () => {
		const p = await h.createProject(owner, "Sprint Flow");
		const path = `/api/projects/${p.id}/sprints`;
		const { data: one } = await owner.post(path, {});
		const { data: two } = await owner.post(path, {});
		assert.deepEqual([one.name, two.name], ["Sprint 1", "Sprint 2"]);

		const done = await h.createIssue(owner, p.id, { status: "backlog", story_points: 3 });
		const open = await h.createIssue(owner, p.id, { status: "backlog", story_points: 5 });
		const { data: planned } = await owner.patch(`/api/projects/${p.id}/issues/bulk`, {
			ids: [done.id, open.id],
			patch: { sprint_id: one.id },
		});
		assert.ok(planned.every((i) => i.status === "todo"), "planned work leaves the backlog status");

		const started = await owner.patch(`${path}/${one.id}/start`, { start_date: "2030-01-01", end_date: "2030-01-15" });
		assert.deepEqual([started.data.status, started.data.committed_points], ["active", 8]);
		assert.equal((await owner.patch(`${path}/${two.id}/start`, {})).status, 400, "one active sprint at a time");
		assert.equal((await owner.del(`${path}/${one.id}`)).status, 400);

		await owner.patch(`/api/tickets/${done.id}`, { status: "done" });
		const completed = await owner.patch(`${path}/${one.id}/complete`, { moveTo: two.id });
		assert.deepEqual([completed.data.status, completed.data.moved], ["completed", 1]);
		assert.equal(completed.data.end_date, "2030-01-15", "the planned end date is kept");
		const issues = await issuesOf(p);
		assert.deepEqual(issues.map((i) => [i.id, i.sprint_id]), [[open.id, two.id]]);

		const { data: reports } = await owner.get(`/api/analytics/projects/${p.id}/analytics`);
		assert.deepEqual(
			reports.velocity.map((v) => [v.committed_points, v.completed_points]),
			[[8, 3]],
		);
	});

	test("two simultaneous starts cannot both win", async () => {
		const p = await h.createProject(owner, "Race");
		const path = `/api/projects/${p.id}/sprints`;
		const made = [(await owner.post(path, {})).data, (await owner.post(path, {})).data];
		const results = await Promise.all(made.map((s) => owner.patch(`${path}/${s.id}/start`, {})));
		assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
	});

	test("burndown only counts the sprint's own issues", async () => {
		const p = await h.createProject(owner, "Burn");
		const path = `/api/projects/${p.id}/sprints`;
		const { data: sprint } = await owner.post(path, {});
		await h.createIssue(owner, p.id, { story_points: 13 });
		const issue = await h.createIssue(owner, p.id, { sprint_id: sprint.id, story_points: 5 });
		await owner.patch(`${path}/${sprint.id}/start`, {});
		await owner.patch(`/api/tickets/${issue.id}`, { status: "done" });
		const { data } = await owner.get(`${path}/${sprint.id}/burndown`);
		assert.deepEqual([data.unit, data.total, data.days[0].remaining], ["points", 5, 0]);
		assert.equal(data.days.length, 15);
		assert.equal(data.days.at(-1).remaining, null);
	});
});

describe("standup", () => {
	test("lists what each person finished, is doing, and is blocked by", async () => {
		const p = await h.createProject(owner, "Daily");
		const make = (title, status) => h.createIssue(owner, p.id, { title, status, assigned_to: owner.id });
		const [done, doing, blocker] = [await make("Shipped", "done"), await make("Doing", "inprogress"), await make("Later", "backlog")];
		await owner.post(`/api/tickets/${blocker.id}/dependencies`, { dependsOnTaskId: doing.id });
		const { data } = await owner.get(`/api/analytics/projects/${p.id}/standup`);
		const [me] = data.people;
		assert.deepEqual(me.done.map((i) => i.id), [done.id]);
		assert.deepEqual(me.now.map((i) => i.id), [doing.id]);
		assert.deepEqual(me.now[0].blockers.map((b) => b.task_key), [blocker.task_key]);
		const future = new Date(Date.now() + 60_000).toISOString();
		const later = await owner.get(`/api/analytics/projects/${p.id}/standup?since=${future}`);
		assert.equal(later.data.people[0].done.length, 0);
	});
});

describe("reports and search", () => {
	test("reports say nothing rather than invent a number", async () => {
		const p = await h.createProject(owner, "Empty");
		const { data, status } = await owner.get(`/api/analytics/projects/${p.id}/analytics`);
		assert.equal(status, 200);
		assert.equal(data.flow.cycleMedian, null);
		assert.equal(data.forecast, null);
		assert.equal(data.throughput.length, 8);
	});

	test("search covers my projects only and treats % literally", async () => {
		const word = `needle${Date.now()}`;
		const issue = await h.createIssue(owner, project.id, { title: `Find the ${word}` });
		const find = async (user, q) => (await user.get(`/api/search?q=${encodeURIComponent(q)}`)).data.issues;
		assert.equal((await find(member, word))[0].id, issue.id);
		assert.equal((await find(member, issue.task_key))[0].id, issue.id);
		assert.equal((await find(outsider, word)).length, 0);
		assert.equal((await find(member, "%%%")).length, 0);
	});

	test("my work lists open issues assigned to me", async () => {
		const issue = await h.createIssue(owner, project.id, { assigned_to: member.id });
		const { data } = await member.get("/api/analytics/my-work");
		assert.ok(data.some((i) => i.id === issue.id && i.project_name === project.name));
		assert.ok(data.every((i) => i.assigned_to === member.id));
	});
});

describe("attachments", () => {
	test("uploads, downloads and refuses a file from another issue", async () => {
		const issue = await h.createIssue(owner, project.id);
		const path = `/api/tickets/${issue.id}/attachments`;
		const file = { fileName: "notes.html", fileType: "text/html", fileSize: 5 };
		const { data: signed } = await owner.post(`${path}/presigned-url`, file);
		const record = { fileName: file.fileName, fileKey: signed.fileKey, fileSize: 5, mimeType: "text/html" };
		assert.equal((await owner.post(path, record)).status, 400, "nothing uploaded yet");
		assert.equal((await h.request("PUT", signed.uploadUrl, { raw: "hello" })).status, 200);
		const { data: saved } = await owner.post(path, record);

		const { data: link } = await viewer.get(`${path}/${saved.id}/url`);
		const download = await h.request("GET", link.url);
		assert.equal(download.data, "hello");
		assert.match(download.headers.get("content-disposition"), /^attachment/);
		assert.equal((await h.request("GET", "/api/files?token=forged")).status, 403);

		const other = await h.createIssue(owner, project.id);
		assert.equal((await owner.post(`/api/tickets/${other.id}/attachments`, record)).status, 400);
		assert.equal((await owner.del(`${path}/${saved.id}`)).status, 200);
		assert.equal((await h.request("GET", link.url)).status, 404);
	});
});

describe("git webhook", () => {
	const push = (id, secret, commits) => {
		const raw = JSON.stringify({ ref: "refs/heads/main", commits });
		const signature = `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
		return h.request("POST", `/api/webhooks/git/${id}`, {
			raw,
			headers: { "Content-Type": "application/json", "X-Hub-Signature-256": signature },
		});
	};

	test("a signed push links the commit and moves the issue, once", async () => {
		const issue = await h.createIssue(owner, project.id);
		const { data } = await owner.post(`/api/projects/${project.id}/webhook`);
		const commit = { id: "c0ffee7788990011", message: `fixes ${issue.task_key}: tidy`, author: { name: "Dev" } };

		assert.equal((await push(project.id, "wrong", [commit])).status, 401);
		assert.equal((await push(project.id, data.secret, [commit])).data.linked.length, 1);
		assert.equal((await push(project.id, data.secret, [commit])).data.linked.length, 0, "redelivery");
		const { data: after } = await owner.get(`/api/tickets/${issue.id}`);
		assert.deepEqual([after.status, after.gitCommits.length], ["done", 1]);
	});

	test("a project without a secret accepts nothing", async () => {
		const p = await h.createProject(owner, "No Hook");
		assert.equal((await push(p.id, "", [])).status, 401);
	});

	test("reads commit messages", () => {
		const { parseCommitMessage: parse } = require("../controllers/webhookController");
		assert.deepEqual(parse("FLUX-12 tidy up"), { keys: ["FLUX-12"], status: null });
		assert.deepEqual(parse("closes [flux-12] and FLUX-13"), { keys: ["FLUX-12", "FLUX-13"], status: "done" });
		assert.deepEqual(parse("wip FLUX-1"), { keys: ["FLUX-1"], status: "inprogress" });
		assert.deepEqual(parse("FLUX-1 status:in_review"), { keys: ["FLUX-1"], status: "inreview" });
	});
});

test("health reports the database", async () => {
	const { status, data } = await h.request("GET", "/api/health");
	assert.equal(status, 200);
	assert.equal(data.services.postgresql.status, "healthy");
});
