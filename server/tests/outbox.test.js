const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers"); // sets the environment, so it must load first
const { withTransaction, runMigrations } = require("../config/db");
const outbox = require("../services/outbox");

// The dispatcher is not started here; each test runs it by hand.
let seen = [];
outbox.registerHandler("probe", async (_db, payload, event) => {
	if (payload.fail) throw new Error("target is down");
	seen.push([event.event_id, payload.n]);
});

const waiting = async () =>
	(await h.pool.query("SELECT * FROM public.outbox WHERE kind = 'probe' ORDER BY id")).rows;

before(() => runMigrations({ quiet: true }));
beforeEach(async () => {
	seen = [];
	await h.pool.query("DELETE FROM public.outbox");
});
after(() => h.pool.end());

test("an event exists only if its change commits", async () => {
	await assert.rejects(
		withTransaction(async (db) => {
			await outbox.enqueue(db, "probe", { n: 1 });
			throw new Error("change failed");
		}),
	);
	assert.equal((await waiting()).length, 0);
});

test("a failed delivery is kept, delayed and retried", async () => {
	await outbox.enqueue(h.pool, "probe", { fail: true });
	await outbox.enqueue(h.pool, "probe", { n: 2 });
	await outbox.dispatchBatch();
	assert.deepEqual(seen.map(([, n]) => n), [2], "one failure does not hold up the rest");
	const [row] = await waiting();
	assert.deepEqual([row.attempts, row.last_error], [1, "target is down"]);
	assert.ok(row.available_at > new Date());

	await h.pool.query(`UPDATE public.outbox SET payload = '{"n":3}', available_at = NOW()`);
	await outbox.dispatchBatch();
	assert.equal((await waiting()).length, 0);
	assert.equal(seen.at(-1)[1], 3);
});

test("competing dispatchers deliver each event once", async () => {
	for (let n = 0; n < 200; n++) await outbox.enqueue(h.pool, "probe", { n });
	await Promise.all(
		Array.from({ length: 5 }, async () => {
			while (await outbox.dispatchBatch());
		}),
	);
	// A worker can find everything claimed and stop early, so finish the remainder.
	while (await outbox.dispatchBatch());
	assert.equal(seen.length, 200);
	assert.equal(new Set(seen.map(([id]) => id)).size, 200);
});
