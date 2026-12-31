const { test } = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");
const mongoose = require("mongoose");
const outbox = require("../services/outbox");
const ActivityLog = require("../models/ActivityLog");

const MONGO = process.env.TEST_MONGO_URI;

test("history goes to MongoDB, once per event, and reads merge both stores", { skip: !MONGO && "TEST_MONGO_URI is not set" }, async () => {
	process.env.MONGO_URI = MONGO;
	await h.start();
	let project;
	try {
		const ann = await h.createUser("Ann Lee");
		project = await h.createProject(ann);
		const issue = await h.createIssue(ann, project.id, { title: "Logged" });
		const history = async () => (await ann.get(`/api/tickets/${issue.id}/activity`)).data;
		await h.eventually(async () => (await history()).length > 0);

		const { rows } = await h.pool.query("SELECT 1 FROM public.activity_log WHERE project_id = $1", [project.id]);
		assert.equal(rows.length, 0, "PostgreSQL is only the fallback");
		assert.match((await history())[0].message, /created AL-\d+ "Logged"/);

		// The same event delivered again, as after a crash between write and delete.
		const [log] = await ActivityLog.find({ taskId: issue.id }).lean();
		await h.pool.query("INSERT INTO public.outbox (kind, payload, event_id) VALUES ('activity', $1, $2)", [
			JSON.stringify({ projectId: project.id, taskId: issue.id, userId: ann.id, userName: "Ann Lee", action: log.action, message: log.message }),
			log._id,
		]);
		while (await outbox.dispatchBatch());
		assert.equal((await history()).length, 1);

		// Entries written to PostgreSQL while MongoDB was away still show.
		await h.pool.query(
			`INSERT INTO public.activity_log (project_id, task_id, user_name, action, message, created_at)
			 VALUES ($1, $2, 'Ann Lee', 'TASK_UPDATED', 'written during an outage', NOW())`,
			[project.id, issue.id],
		);
		assert.deepEqual((await history()).map((e) => e.message.slice(0, 7)), ["written", "created"]);
	} finally {
		await ActivityLog.deleteMany({ projectId: project?.id });
		await h.stop();
	}
	assert.equal(mongoose.connection.readyState, 0);
});
