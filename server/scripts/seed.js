/**
 * Fill the database with a demo team mid-sprint.
 *
 * This DELETES all existing data first, so it refuses to run in production or
 * when it finds accounts it did not create. Pass --force to override the second
 * check on a development database you are happy to lose.
 */
const bcrypt = require("bcryptjs");
const { pool, withTransaction, runMigrations } = require("../config/db");

const PASSWORD = "password123";
const DAY = 24 * 60 * 60 * 1000;
const at = (days) => new Date(Date.now() + days * DAY);
const day = (days) => at(days).toISOString().slice(0, 10);

const PEOPLE = {
	sanskriti: "Sanskriti Gupta",
	aria: "Aria Chen",
	rohan: "Rohan Mehta",
	priya: "Priya Nair",
};

const SPRINTS = [
	{ name: "Sprint 1", goal: "Accounts, projects and a basic board", from: -56, to: -42, status: "completed", committed: 24 },
	{ name: "Sprint 2", goal: "Comments, mentions and live updates", from: -42, to: -28, status: "completed", committed: 26 },
	{ name: "Sprint 3", goal: "Search, permissions and attachments", from: -28, to: -14, status: "completed", committed: 25 },
	{ name: "Sprint 4", goal: "A new teammate can plan their first sprint without asking for help", from: -8, to: 6, status: "active", committed: 34 },
	{ name: "Sprint 5", goal: "", from: null, to: null, status: "planned" },
];

// [type, title, status, priority, who, points, sprint, tags, options]
// `started` and `done` are days from now.
const FLUX = [
	["story", "Sign up and sign in with email", "done", "high", "rohan", 5, 1, ["auth"], { started: -55, done: -51 }],
	["story", "Create a project and invite people", "done", "high", "sanskriti", 8, 1, ["projects"], { started: -54, done: -47 }],
	["task", "Drag cards between columns", "done", "medium", "aria", 5, 1, ["board"], { started: -50, done: -45 }],
	["story", "Comment on an issue", "done", "medium", "priya", 5, 2, ["comments"], { started: -41, done: -37 }],
	["story", "Push changes to everyone viewing a board", "done", "high", "rohan", 8, 2, ["realtime"], { started: -40, done: -32 }],
	["task", "Notify people when they are mentioned", "done", "medium", "sanskriti", 8, 2, ["notifications"], { started: -36, done: -30 }],
	["story", "Search issues, comments and projects", "done", "medium", "aria", 5, 3, ["search"], { started: -27, done: -22 }],
	["task", "Upload attachments straight to storage", "done", "medium", "rohan", 8, 3, ["attachments"], { started: -26, done: -18 }],
	["bug", "Due dates show a day early west of UTC", "done", "high", "priya", 2, 3, ["dates"], { started: -20, done: -17 }],

	["task", "Order the backlog by dragging", "done", "high", "sanskriti", 5, 4, ["backlog"], { started: -8, done: -6, due: -5 }],
	["bug", "Card snaps back when dropped into an empty column", "done", "high", "aria", 3, 4, ["board"], { started: -6, done: -4 }],
	["task", "Remember board filters in the URL", "done", "low", "priya", 2, 4, ["board"], { started: -4, done: -2 }],
	["story", "Carry unfinished work into the next sprint", "inreview", "high", "sanskriti", 5, 4, ["sprints"], { started: -5, due: 1, subs: [["List what is unfinished", 1], ["Choose next sprint or backlog", 1], ["Record points committed", 1]] }],
	["story", "Burndown that only counts this sprint", "inprogress", "high", "sanskriti", 5, 4, ["reports"], { started: -3, due: 0, subs: [["Query points completed per day", 1], ["Work out the ideal line", 1], ["Stop the line at today", 0], ["Fall back to issue counts", 0]] }],
	["bug", "Two people dragging the same card lose one move", "inprogress", "urgent", "rohan", 3, 4, ["realtime", "board"], { started: -1, due: 1 }],
	["task", "Keyboard shortcuts for the board", "todo", "medium", "aria", 3, 4, ["board", "accessibility"], { due: 3 }],
	["story", "Empty states that explain the next step", "todo", "medium", "priya", 3, 4, ["onboarding"], { due: 4 }],
	["bug", "Overdue label stays after an issue is done", "todo", "high", "sanskriti", 2, 4, ["dates"], { due: -1 }],
	["task", "Write the first-sprint guide", "todo", "low", null, 3, 4, ["docs", "onboarding"], {}],

	["story", "Save a set of filters as a view", "todo", "medium", "aria", 5, 5, ["board"], {}],
	["task", "Import issues from CSV", "todo", "medium", null, 8, 5, ["import"], {}],

	["story", "Weekly email with what changed", "backlog", "low", null, 5, null, ["notifications"], {}],
	["task", "Export a report as CSV", "backlog", "low", "priya", 2, null, ["reports"], {}],
	["bug", "Long titles push the menu off small screens", "backlog", "medium", null, 1, null, ["mobile"], {}],
	["story", "Show commits from linked branches", "backlog", "medium", "rohan", 5, null, ["git"], {}],
	["task", "Audit colour contrast in dark mode", "backlog", "medium", "aria", 3, null, ["accessibility"], {}],
];

const MOBILE = [
	["story", "Read and reply to comments offline", "inprogress", "high", "aria", 8, null, ["offline"], { started: -4 }],
	["bug", "Push notification opens the wrong issue", "todo", "urgent", "sanskriti", 3, null, ["notifications"], { due: 2 }],
	["task", "Share an issue from another app", "todo", "medium", "priya", 3, null, ["share"], {}],
	["task", "Set up the Android release build", "done", "medium", "rohan", 5, null, ["release"], { started: -9, done: -6 }],
];

const DATA = [
	["story", "Forecast a sprint's finish from past sprints", "inreview", "medium", "rohan", 5, null, ["forecast"], { started: -5 }],
	["task", "Nightly job to summarise issue history", "todo", "medium", "sanskriti", 5, null, ["pipeline"], { due: 5 }],
	["task", "Agree what counts as cycle time", "done", "high", "rohan", 1, null, ["metrics"], { started: -7, done: -6 }],
];

const assertSafe = async () => {
	if (process.env.NODE_ENV === "production") {
		throw new Error("Refusing to seed: this deletes all data and NODE_ENV is production.");
	}
	const { rows } = await pool.query("SELECT COUNT(*)::INT AS n FROM public.users WHERE email NOT LIKE '%@flux.dev'");
	if (rows[0].n > 0 && !process.argv.includes("--force")) {
		throw new Error(
			`Refusing to seed: this database has ${rows[0].n} account(s) the seed did not create, and seeding deletes everything.\n` +
				"If this is a development database you can lose, run: npm run seed -- --force",
		);
	}
};

const seedProject = async (db, { name, key, description, owner, users, sprints = [], issues }) => {
	const insert = async (sql, values) => (await db.query(`${sql} RETURNING id`, values)).rows[0]?.id;

	const projectId = await insert(
		"INSERT INTO public.projects (name, key, description, created_by, issue_counter) VALUES ($1, $2, $3, $4, $5)",
		[name, key, description, users[owner], 100 + issues.length],
	);
	for (const [who, id] of Object.entries(users)) {
		await db.query("INSERT INTO public.projects_members (project_id, user_id, role) VALUES ($1, $2, $3)", [
			projectId,
			id,
			who === owner ? "owner" : "member",
		]);
	}
	await db.query(
		"INSERT INTO public.project_wip_limits (project_id, column_id, wip_limit) VALUES ($1, 'inprogress', 4), ($1, 'inreview', 3)",
		[projectId],
	);

	const sprintIds = [];
	for (const s of sprints) {
		sprintIds.push(
			await insert(
				`INSERT INTO public.sprints (project_id, name, goal, start_date, end_date, status, started_at, completed_at, committed_points)
				 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
				[
					projectId,
					s.name,
					s.goal,
					s.from === null ? null : day(s.from),
					s.to === null ? null : day(s.to),
					s.status,
					s.status === "planned" ? null : at(s.from),
					s.status === "completed" ? at(s.to) : null,
					s.committed ?? null,
				],
			),
		);
	}

	const ids = [];
	for (const [i, [type, title, status, priority, who, points, sprint, tags, o]] of issues.entries()) {
		const created = at((o.started ?? -9) - 4);
		const touched = at(o.done ?? o.started ?? -9);
		const id = await insert(
			`INSERT INTO public.tasks
				(project_id, task_key, type, title, status, priority, assigned_to, created_by, sprint_id, story_points,
				 tags, due_date, position, started_at, completed_at, created_at, updated_at)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
			[
				projectId,
				`${key}-${101 + i}`,
				type,
				title,
				status,
				priority,
				who && users[who],
				users[owner],
				sprint ? sprintIds[sprint - 1] : null,
				points,
				tags,
				o.due === undefined ? null : day(o.due),
				(i + 1) * 1024,
				o.started === undefined ? null : at(o.started),
				o.done === undefined ? null : at(o.done),
				created,
				touched,
			],
		);
		ids.push(id);
		for (const [n, [subtask, complete]] of (o.subs || []).entries()) {
			await db.query("INSERT INTO public.subtasks (task_id, title, is_completed, position) VALUES ($1, $2, $3, $4)", [
				id,
				subtask,
				Boolean(complete),
				n,
			]);
		}
		if (o.started !== undefined && who) {
			await db.query(
				`INSERT INTO public.activity_log (project_id, task_id, user_id, user_name, action, message, created_at)
				 VALUES ($1, $2, $3, $4, 'STATUS_CHANGE', $5, $6)`,
				[
					projectId,
					id,
					users[who],
					PEOPLE[who],
					`moved ${key}-${101 + i} from ${o.done === undefined ? "To do to In progress" : "In review to Done"}`,
					touched,
				],
			);
		}
	}
	return { projectId, ids };
};

const seed = async () => {
	await runMigrations();
	await assertSafe();

	await withTransaction(async (db) => {
		// Everything else cascades from these two.
		await db.query("DELETE FROM public.projects");
		await db.query("DELETE FROM public.users");

		const password = await bcrypt.hash(PASSWORD, 10);
		const users = {};
		for (const [who, name] of Object.entries(PEOPLE)) {
			const { rows } = await db.query(
				"INSERT INTO public.users (name, email, password) VALUES ($1, $2, $3) RETURNING id",
				[name, `${who}@flux.dev`, password],
			);
			users[who] = rows[0].id;
		}

		const flux = await seedProject(db, {
			name: "Flux Core Platform",
			key: "FLUX",
			description: "The web app and API",
			owner: "sanskriti",
			users,
			sprints: SPRINTS,
			issues: FLUX,
		});
		await seedProject(db, { name: "Mobile App", key: "MOB", description: "iOS and Android", owner: "aria", users, issues: MOBILE });
		await seedProject(db, { name: "Analytics Pipeline", key: "DATA", description: "Reporting and forecasts", owner: "rohan", users, issues: DATA });

		const issue = (n) => flux.ids[n - 101];
		const burndown = issue(114);
		await db.query("UPDATE public.tasks SET description = $1 WHERE id = $2", [
			"The chart adds up every issue touched during the sprint's dates, including ones that were never in it.\n\nIt should count only this sprint's issues, use the day each was finished, and stop at today rather than drawing a flat line into the future.",
			burndown,
		]);
		await db.query(
			`INSERT INTO public.comments (task_id, author_id, body, created_at) VALUES
				($1, $2, '@Sanskriti should this use points or a count when some issues have no estimate?', $4),
				($1, $3, 'Points if anything in the sprint is estimated, otherwise a count. The axis will say which.', $5)`,
			[burndown, users.rohan, users.sanskriti, at(-1), at(-0.9)],
		);
		await db.query(
			"INSERT INTO public.task_dependencies (task_id, depends_on_task_id, dependency_type) VALUES ($1, $2, 'blocks')",
			[issue(115), issue(116)],
		);
		await db.query(
			`INSERT INTO public.notifications (user_id, actor_id, project_id, task_id, type, title, message, is_read, created_at) VALUES
				($1, $2, $4, $5, 'mention', 'Burndown that only counts this sprint', 'Rohan Mehta mentioned you in FLUX-114: @Sanskriti should this use points or a count when some issues have no estimate?', FALSE, $7),
				($1, $3, $4, $6, 'assignment', 'Overdue label stays after an issue is done', 'Aria Chen assigned you FLUX-118', TRUE, $8)`,
			[users.sanskriti, users.rohan, users.aria, flux.projectId, burndown, issue(118), at(-1), at(-3)],
		);
	});

	console.log(`Seeded 3 projects. Sign in as sanskriti@flux.dev, aria@flux.dev, rohan@flux.dev or priya@flux.dev (password: ${PASSWORD}).`);
};

seed()
	.catch((err) => {
		console.error(err.message);
		process.exitCode = 1;
	})
	.finally(() => pool.end());
