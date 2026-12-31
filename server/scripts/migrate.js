const { pool, runMigrations } = require("../config/db");

runMigrations()
	.then(() => console.log("Database is up to date"))
	.catch((err) => {
		console.error(err.message);
		process.exitCode = 1;
	})
	.finally(() => pool.end());
