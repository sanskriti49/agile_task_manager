const fs = require("fs");
const path = require("path");
const { Pool, types } = require("pg");
require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });

// Return DATE columns as the plain "YYYY-MM-DD" they are. The driver's default
// turns them into a Date at local midnight, which shifts the day on the wire.
types.setTypeParser(types.builtins.DATE, (value) => value);

const connectionString = process.env.DATABASE_URL;

const needsSSL =
	connectionString &&
	(connectionString.includes("neon.tech") ||
		connectionString.includes("sslmode=require") ||
		process.env.DATABASE_SSL === "true" ||
		(process.env.NODE_ENV === "production" && process.env.DATABASE_SSL !== "false"));

const pool = new Pool({
	connectionString,
	max: Number(process.env.DATABASE_POOL_SIZE) || 10,
	connectionTimeoutMillis: 10000,
	idleTimeoutMillis: 30000,
	// One runaway query must not hold a connection the whole API is waiting for.
	statement_timeout: 15000,
	idle_in_transaction_session_timeout: 15000,
	ssl: needsSSL ? { rejectUnauthorized: false } : false,
});

// An idle connection dropping (a database restart, a serverless pause) is
// routine: the pool discards it and opens another on the next query.
pool.on("error", (err) => {
	console.error("Idle PostgreSQL client error:", err.message);
});

const commitListeners = new Set();
/** Be told after each transaction commits. */
const onCommit = (listener) => commitListeners.add(listener);

/** Run `fn` in a transaction, rolling back if it throws. */
const withTransaction = async (fn) => {
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		const result = await fn(client);
		await client.query("COMMIT");
		for (const listener of commitListeners) listener();
		return result;
	} catch (err) {
		await client.query("ROLLBACK").catch(() => {});
		throw err;
	} finally {
		client.release();
	}
};

const MIGRATION_LOCK = 72170401;

/**
 * Apply each migration once, in order, each in its own transaction. Throws on
 * failure so the server never starts against a half-migrated schema.
 */
const runMigrations = async ({ quiet = false } = {}) => {
	if (!connectionString) {
		throw new Error("DATABASE_URL is not set. Copy server/.env.example to server/.env and fill it in.");
	}

	const client = await pool.connect();
	try {
		// Migrations may take longer than a request is allowed to.
		await client.query("SET statement_timeout = 0; SET idle_in_transaction_session_timeout = 0");
		await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
		// gen_random_uuid() is built in from Postgres 13; older servers need this.
		await client.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"').catch(() => {});
		await client.query(
			`CREATE TABLE IF NOT EXISTS public.schema_migrations (
				name TEXT PRIMARY KEY,
				applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
			)`,
		);

		const applied = new Set(
			(await client.query("SELECT name FROM public.schema_migrations")).rows.map((r) => r.name),
		);
		const dir = path.join(__dirname, "../migrations");
		const pending = fs
			.readdirSync(dir)
			.filter((f) => f.endsWith(".sql") && !applied.has(f))
			.sort();

		for (const file of pending) {
			await client.query("BEGIN");
			try {
				await client.query(fs.readFileSync(path.join(dir, file), "utf8"));
				await client.query("INSERT INTO public.schema_migrations (name) VALUES ($1)", [file]);
				await client.query("COMMIT");
			} catch (err) {
				await client.query("ROLLBACK");
				err.message = `Migration ${file} failed: ${err.message}`;
				throw err;
			}
			if (!quiet) console.log(`Applied migration ${file}`);
		}
	} finally {
		// Closing the connection drops the lock and the settings above.
		client.release(true);
	}
};

module.exports = { pool, withTransaction, onCommit, runMigrations };
