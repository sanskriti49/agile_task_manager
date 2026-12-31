const pad = (n) => String(n).padStart(2, "0");

/** Today where the person is, as YYYY-MM-DD. */
export const today = () => {
	const d = new Date();
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// A calendar day is read as local midnight; `new Date("2026-01-31")` would be UTC.
const parseDay = (day) => new Date(`${day}T00:00:00`);

export const daysUntil = (day) => Math.round((parseDay(day) - parseDay(today())) / 86400000);

export const addDays = (day, n) => {
	const d = parseDay(day);
	d.setDate(d.getDate() + n);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const formatDay = (day) => {
	const d = parseDay(day);
	const sameYear = d.getFullYear() === new Date().getFullYear() || Math.abs(daysUntil(day)) < 120;
	return d.toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
		...(!sameYear && { year: "numeric" }),
	});
};

/** "Today", "Tomorrow", "Yesterday", or the date. */
export const formatDue = (day) => {
	const n = daysUntil(day);
	if (n === 0) return "Today";
	if (n === 1) return "Tomorrow";
	if (n === -1) return "Yesterday";
	return formatDay(day);
};

export const isOverdue = (issue) =>
	Boolean(issue.due_date) && issue.status !== "done" && issue.due_date < today();

export const timeAgo = (iso) => {
	const seconds = Math.max(0, (Date.now() - new Date(iso)) / 1000);
	if (seconds < 60) return "just now";
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
	if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
	if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d ago`;
	return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
