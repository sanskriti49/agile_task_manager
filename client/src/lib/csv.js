/** Parse CSV text into rows of strings. Handles quotes, and commas or line breaks inside them. */
export const parseCsv = (text) => {
	const rows = [];
	let row = [];
	let cell = "";
	let quoted = false;
	const source = text.replace(/^\uFEFF/, "");
	for (let i = 0; i < source.length; i++) {
		const ch = source[i];
		if (quoted) {
			if (ch !== '"') cell += ch;
			else if (source[i + 1] === '"') {
				cell += '"';
				i++;
			} else quoted = false;
		} else if (ch === '"') quoted = true;
		else if (ch === ",") {
			row.push(cell);
			cell = "";
		} else if (ch === "\n") {
			row.push(cell.replace(/\r$/, ""));
			rows.push(row);
			row = [];
			cell = "";
		} else cell += ch;
	}
	if (cell || row.length) rows.push([...row, cell.replace(/\r$/, "")]);
	return rows.filter((r) => r.some((c) => c.trim()));
};

// Column names used by Jira, Linear, Trello exports and our own, in order of preference.
const COLUMNS = {
	title: ["summary", "title", "name", "card name", "issue"],
	description: ["description", "card description"],
	status: ["status", "state", "list name"],
	priority: ["priority"],
	type: ["issue type", "type"],
	story_points: ["story points", "custom field (story points)", "custom field (story point estimate)", "story point estimate", "estimate", "points"],
	due_date: ["due date", "due"],
	assignee: ["assignee", "assigned to", "members"],
	tags: ["labels", "label", "tags"],
};

export const readStatus = (value) => {
	const v = value.toLowerCase().replace(/[^a-z]/g, "");
	if (/done|closed|resolved|complete|cancel|shipped/.test(v)) return "done";
	if (/review|testing|qa|verify/.test(v)) return "inreview";
	// Before "in progress": "Selected for Development" and "Not started" contain its words.
	if (/todo|selected|ready|unstarted|notstarted/.test(v)) return "todo";
	if (/progress|doing|started|development/.test(v)) return "inprogress";
	return "backlog";
};

export const readPriority = (value) => {
	const v = value.trim().toLowerCase();
	if (["highest", "urgent", "critical", "blocker", "p0"].includes(v)) return "urgent";
	if (["high", "major", "p1"].includes(v)) return "high";
	if (["low", "lowest", "minor", "trivial", "p3", "p4"].includes(v)) return "low";
	return "medium";
};

const readType = (value) => {
	const v = value.toLowerCase();
	if (/bug|defect/.test(v)) return "bug";
	return /story|feature|epic/.test(v) ? "story" : "task";
};

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const isoDay = (y, m, d) => {
	const day = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
	const date = new Date(`${day}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) ? day : null;
};

/** 2026-01-31 or Jira's 31/Jan/26. An all-number date like 03/04/26 is ambiguous, so it is left out. */
export const readDate = (value) => {
	const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
	if (iso) return isoDay(iso[1], iso[2], iso[3]);
	const named = /^(\d{1,2})[/ -]([a-z]{3})[a-z]*[/ -](\d{4}|\d{2})\b/i.exec(value.trim());
	const month = named && MONTHS.indexOf(named[2].toLowerCase()) + 1;
	return month ? isoDay(named[3].length === 2 ? `20${named[3]}` : named[3], month, named[1]) : null;
};

/** Turn an exported file into issues, plus a note of anything that could not be read. */
export const readIssues = (text) => {
	const [head = [], ...rows] = parseCsv(text);
	const names = head.map((h) => h.trim().toLowerCase());
	// A header can repeat: Jira writes one "Labels" column per label.
	const find = (field) => {
		const name = COLUMNS[field].find((c) => names.includes(c));
		return names.flatMap((n, i) => (n === name ? [i] : []));
	};
	const at = Object.fromEntries(Object.keys(COLUMNS).map((f) => [f, find(f)]));
	if (at.title.length === 0) {
		throw new Error("No title column found. The first row needs a column called Summary or Title.");
	}

	const issues = [];
	let badDates = 0;
	for (const row of rows) {
		const get = (field) => (row[at[field][0]] || "").trim();
		const title = get("title").replace(/\s+/g, " ").slice(0, 255);
		if (!title) continue;
		const due_date = readDate(get("due_date"));
		if (get("due_date") && !due_date) badDates++;
		issues.push({
			title,
			description: get("description").slice(0, 50000),
			status: readStatus(get("status")),
			priority: readPriority(get("priority")),
			type: readType(get("type")),
			story_points: Math.min(999, Math.max(0, Math.round(Number(get("story_points")) || 0))),
			due_date,
			tags: [...new Set(at.tags.flatMap((i) => (row[i] || "").split(/[,;]/)).map((t) => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 20),
			assignee: get("assignee").slice(0, 255),
		});
	}
	return { issues, badDates };
};
