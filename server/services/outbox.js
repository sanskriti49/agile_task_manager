const { pool, withTransaction, onCommit } = require("../config/db");

/**
 * Transactional outbox.
 *
 * `enqueue` writes an event using the caller's transaction, so the event exists
 * if and only if the change does. The dispatcher claims events with
 * FOR UPDATE SKIP LOCKED, which lets any number of API instances share the work
 * without handing the same event to two of them.
 *
 * A PostgreSQL side effect commits in the same transaction that removes the
 * event, so it happens exactly once. An external one (MongoDB) can repeat after
 * a crash and must be idempotent; it gets the event's id to use as a key.
 */
const BATCH = 50;
const MAX_ATTEMPTS = 12;
const POLL_MS = 5000;

const handlers = {};
const registerHandler = (kind, handler) => {
	handlers[kind] = handler;
};

const enqueue = async (db, kind, payload) => {
	await db.query("INSERT INTO public.outbox (kind, payload) VALUES ($1, $2)", [kind, JSON.stringify(payload)]);
	if (db === pool) kick();
};

const deliver = async (db, event) => {
	await db.query("SAVEPOINT event");
	try {
		const after = await handlers[event.kind](db, event.payload, event);
		await db.query("DELETE FROM public.outbox WHERE id = $1", [event.id]);
		return after;
	} catch (err) {
		await db.query("ROLLBACK TO SAVEPOINT event");
		if (err.code === "23503") {
			// The project or person it concerned has since been deleted.
			await db.query("DELETE FROM public.outbox WHERE id = $1", [event.id]);
			return null;
		}
		// Back off 2s, 4s, 8s ... to about an hour. Events that run out of attempts
		// stay in the table with their error, for someone to look at.
		await db.query(
			`UPDATE public.outbox SET attempts = attempts + 1, last_error = $2,
				available_at = NOW() + LEAST(POWER(2, attempts + 1), 3600) * INTERVAL '1 second'
			 WHERE id = $1`,
			[event.id, String(err.message).slice(0, 500)],
		);
		console.error(`Outbox ${event.kind} ${event.event_id} failed (attempt ${event.attempts + 1}):`, err.message);
		return null;
	}
};

const dispatchBatch = async () => {
	const { count, callbacks } = await withTransaction(async (db) => {
		const { rows } = await db.query(
			`SELECT * FROM public.outbox
			 WHERE available_at <= NOW() AND attempts < $1
			 ORDER BY id LIMIT $2 FOR UPDATE SKIP LOCKED`,
			[MAX_ATTEMPTS, BATCH],
		);
		const callbacks = [];
		for (const event of rows) callbacks.push(await deliver(db, event));
		return { count: rows.length, callbacks };
	});
	// Live pushes wait until what they announce is committed.
	for (const after of callbacks) after?.();
	return count;
};

let running = null;
let again = false;
let timer = null;

const drain = async () => {
	do {
		again = false;
		while ((await dispatchBatch()) === BATCH);
	} while (again);
};

const kick = () => {
	if (!timer) return; // not started, or shutting down
	if (running) {
		again = true;
		return;
	}
	running = drain()
		.catch((err) => console.error("Outbox dispatch failed:", err.message))
		.finally(() => {
			running = null;
		});
};

const start = () => {
	// The poll covers retries, and events left behind by an instance that died.
	timer = setInterval(kick, POLL_MS);
	timer.unref();
	onCommit(kick);
	kick();
};

const stop = async () => {
	clearInterval(timer);
	timer = null;
	await running;
};

module.exports = { enqueue, registerHandler, dispatchBatch, start, stop };
