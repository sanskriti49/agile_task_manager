export const STATUSES = [
	{ id: "backlog", label: "Backlog" },
	{ id: "todo", label: "To do" },
	{ id: "inprogress", label: "In progress" },
	{ id: "inreview", label: "In review" },
	{ id: "done", label: "Done" },
];

export const PRIORITIES = [
	{ id: "urgent", label: "Urgent" },
	{ id: "high", label: "High" },
	{ id: "medium", label: "Medium" },
	{ id: "low", label: "Low" },
];

export const TYPES = [
	{ id: "task", label: "Task" },
	{ id: "story", label: "Story" },
	{ id: "bug", label: "Bug" },
];

export const POINTS = [0, 1, 2, 3, 5, 8, 13, 21];

export const statusLabel = (id) => STATUSES.find((s) => s.id === id)?.label || id;

export const canEdit = (role) => role && role !== "viewer";
export const canManage = (role) => role === "owner" || role === "admin";

export const byPosition = (a, b) => a.position - b.position;

export const sumPoints = (issues) => issues.reduce((n, i) => n + i.story_points, 0);

/** Apply a patch the way the server will, so the screen is right before it replies. */
export const patchIssue = (issue, patch, members = []) => {
	const next = { ...issue, ...patch };
	if (patch.status === "backlog" && patch.sprint_id === undefined) next.sprint_id = null;
	if (patch.sprint_id && next.status === "backlog") next.status = "todo";
	if ("assigned_to" in patch) {
		const person = members.find((m) => m.id === patch.assigned_to);
		next.assignee_name = person?.name || null;
		next.assignee_avatar = person?.avatar_url || null;
	}
	return next;
};

/**
 * Read shorthand typed into a title:
 *   "Fix login !high @aria #auth 3pt /bug"
 * Anything that does not match a real option stays in the title.
 */
export const parseQuickAdd = (text, { members = [], me } = {}) => {
	const fields = {};
	const tags = [];
	const title = text
		.split(/(\s+)/)
		.filter((word) => {
			const [mark, rest] = [word[0], word.slice(1).toLowerCase()];
			if (mark === "!" && rest) {
				const match = PRIORITIES.find((p) => p.id.startsWith(rest));
				if (match) fields.priority = match.id;
				return !match;
			}
			if (mark === "/" && rest) {
				const match = TYPES.find((t) => t.id === rest);
				if (match) fields.type = match.id;
				return !match;
			}
			if (mark === "@" && rest) {
				const match =
					rest === "me"
						? members.find((m) => m.id === me)
						: members.find((m) => m.name.toLowerCase().replace(/\s+/g, "").startsWith(rest)) ||
							members.find((m) => m.name.toLowerCase().split(" ").some((n) => n.startsWith(rest)));
				if (match) fields.assigned_to = match.id;
				return !match;
			}
			if (mark === "#" && /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(rest)) {
				tags.push(rest);
				return false;
			}
			const points = /^(\d{1,2})(pt|pts)$/i.exec(word);
			if (points) fields.story_points = Number(points[1]);
			return !points;
		})
		.join("")
		.replace(/\s+/g, " ")
		.trim();
	if (tags.length) fields.tags = [...new Set(tags)];
	return { title, fields };
};

export const branchName = (issue) =>
	`${issue.task_key.toLowerCase()}-${issue.title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 40)
		.replace(/-$/, "")}`;
