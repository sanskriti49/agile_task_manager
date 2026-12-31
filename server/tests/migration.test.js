const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

const url = new URL(process.env.TEST_DATABASE_URL);
const scratch = `${url.pathname.slice(1)}_migration`;
const migration = (n) => {
	const dir = path.join(__dirname, "../migrations");
	return fs.readFileSync(path.join(dir, fs.readdirSync(dir).sort()[n]), "utf8");
};

const admin = async (sql) => {
	const client = new Client({ connectionString: url.href });
	await client.connect();
	await client.query(sql);
	await client.end();
};

after(() => admin(`DROP DATABASE IF EXISTS "${scratch}"`));

test("0004 repairs the data older versions left behind", async () => {
	await admin(`DROP DATABASE IF EXISTS "${scratch}"`);
	await admin(`CREATE DATABASE "${scratch}"`);
	const db = new Client({ connectionString: Object.assign(new URL(url), { pathname: `/${scratch}` }).href });
	await db.connect();
	try {
		for (const n of [0, 1, 2]) await db.query(migration(n));
		const one = async (sql, args) => (await db.query(sql, args)).rows[0];
		const p = await one("INSERT INTO projects (name) VALUES ('Checkout') RETURNING id");
		const empty = await one("INSERT INTO projects (name) VALUES ('42') RETURNING id");
		const add = (title, key, status, extra = {}) =>
			one(
				`INSERT INTO tasks (project_id, title, task_key, status, priority, due_date, created_at)
				 VALUES ($1, $2, $3, $4, $5, $6, NOW() + ($7 || ' seconds')::INTERVAL) RETURNING id`,
				[p.id, title, key, status, extra.priority || "medium", extra.due || null, String(extra.age || 0)],
			);
		const a = await add("original", "ENG-103", "in_progress", { due: "2026-05-01T00:00:00Z" });
		const b = await add("duplicate key", "ENG-103", "done", { age: 1 });
		const c = await add("no key", null, "weird", { age: 2, priority: "HIGH" });
		await db.query("INSERT INTO sprints (project_id, name, status) VALUES ($1, 'x', 'active'), ($1, 'y', 'active')", [p.id]);
		await db.query(
			"INSERT INTO task_dependencies (task_id, depends_on_task_id, dependency_type) VALUES ($1, $2, 'blocked_by')",
			[a.id, b.id],
		);

		await db.query(migration(3));

		const get = (id) => one("SELECT *, due_date::TEXT AS due FROM tasks WHERE id = $1", [id]);
		const [ra, rb, rc] = [await get(a.id), await get(b.id), await get(c.id)];
		assert.deepEqual([ra.task_key, ra.status, ra.due], ["ENG-103", "inprogress", "2026-05-01"]);
		assert.deepEqual([rb.task_key, rb.status, Boolean(rb.completed_at)], ["ENG-104", "done", true]);
		assert.deepEqual([rc.task_key, rc.status, rc.priority], ["ENG-105", "todo", "high"]);
		const project = await one("SELECT key, issue_counter FROM projects WHERE id = $1", [p.id]);
		assert.deepEqual(project, { key: "ENG", issue_counter: 105 });
		assert.equal((await one("SELECT key FROM projects WHERE id = $1", [empty.id])).key, "PRJ");
		assert.equal((await one("SELECT COUNT(*)::INT AS n FROM sprints WHERE status = 'active'")).n, 1);
		const dep = await one("SELECT task_id, depends_on_task_id, dependency_type FROM task_dependencies");
		assert.deepEqual(dep, { task_id: b.id, depends_on_task_id: a.id, dependency_type: "blocks" });
	} finally {
		await db.end();
	}
});
