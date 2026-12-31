import { api } from "./api";

/** Issues someone made on the homepage, kept in their browser until they sign up. */
const KEY = "flux-draft";

export const readDraft = () => {
	try {
		const saved = JSON.parse(localStorage.getItem(KEY));
		return Array.isArray(saved) ? saved : [];
	} catch {
		return [];
	}
};

export const saveDraft = (issues) => {
	try {
		if (issues.length) localStorage.setItem(KEY, JSON.stringify(issues));
		else localStorage.removeItem(KEY);
	} catch {
		// Storage is blocked: signing up still works, the board just starts empty.
	}
};

let project = null; // kept so that a retry does not make a second project
let running = null;

/** Turn the draft into a real project. Returns its id, or null when there is no draft. */
export const claimDraft = (email) => {
	running ||= (async () => {
		const issues = readDraft();
		if (!issues.length) return null;
		project ||= await api.post("/projects", { name: "My project" });
		await api.post(`/projects/${project.id}/issues/import`, {
			// Theirs, unless they named one of the homepage's made-up people.
			issues: issues.map(({ title, status, type, priority, story_points, tags, assigned_to }) => ({
				...{ title, status, type, priority, story_points, tags },
				assignee: assigned_to ? "" : email,
			})),
		});
		saveDraft([]);
		const { id } = project;
		project = null;
		return id;
	})().finally(() => {
		running = null;
	});
	return running;
};
