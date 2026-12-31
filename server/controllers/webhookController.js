const crypto = require("crypto");
const { pool, withTransaction } = require("../config/db");
const { HttpError } = require("../utils/httpError");
const { logActivity } = require("../services/activity");
const { emitToProject } = require("../services/realtime");
const { fetchIssues, updateRow, recordChanges } = require("../services/issues");

const STATUS_WORDS = {
	done: "done",
	inreview: "inreview",
	in_review: "inreview",
	review: "inreview",
	inprogress: "inprogress",
	in_progress: "inprogress",
	todo: "todo",
	backlog: "backlog",
};

const KEY = "[A-Z][A-Z0-9]*-\\d+";

/**
 * Find the issues a commit mentions and the status it asks for.
 *   "FLUX-101 tidy up"                -> link only
 *   "fixes FLUX-101" / "closes ..."   -> link and move to Done
 *   "wip FLUX-101" / "starts ..."     -> link and move to In progress
 *   "FLUX-101 ... status:in_review"   -> link and move to that status
 */
const parseCommitMessage = (message) => {
	const keys = [...new Set((message.match(new RegExp(`\\b${KEY}\\b`, "gi")) || []).map((k) => k.toUpperCase()))];
	const explicit = /\bstatus:(\w+)/i.exec(message);
	const verb = (words) => new RegExp(`\\b(${words}):?\\s+\\[?${KEY}\\b`, "i").test(message);

	let status = null;
	if (explicit) status = STATUS_WORDS[explicit[1].toLowerCase()] || null;
	else if (verb("fix|fixes|fixed|resolve|resolves|resolved|close|closes|closed")) status = "done";
	else if (verb("start|starts|started|working on|wip")) status = "inprogress";
	return { keys, status };
};

const safeEqual = (a, b) => {
	const x = Buffer.from(String(a || ""));
	const y = Buffer.from(String(b || ""));
	return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** GitHub signs the body with the secret; GitLab sends the secret itself. */
const isAuthentic = (req, secret) => {
	if (!secret) return false;
	const signature = req.get("x-hub-signature-256");
	if (signature) {
		const expected = `sha256=${crypto.createHmac("sha256", secret).update(req.rawBody || "").digest("hex")}`;
		return safeEqual(signature, expected);
	}
	return safeEqual(req.get("x-gitlab-token"), secret);
};

/** Link a commit and apply the status it asks for. Null if it was already linked. */
const linkCommit = (projectId, taskId, commit, status, author) =>
	withTransaction(async (db) => {
		const { rowCount } = await db.query(
			`INSERT INTO public.task_git_commits (task_id, commit_hash, commit_message, author_name, branch, commit_url)
			 VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (task_id, commit_hash) DO NOTHING`,
			[taskId, commit.hash, commit.message, author.slice(0, 100), commit.branch?.slice(0, 100), commit.url],
		);
		if (!rowCount) return null; // a redelivery; its effects already happened
		const before = await fetchIssues(db, [taskId]);
		if (status && status !== before[0].status) await updateRow(db, before[0], { status });
		const after = await fetchIssues(db, [taskId]);
		await logActivity(db, {
			projectId,
			taskId,
			userName: author.slice(0, 100),
			action: "GIT_COMMIT_LINKED",
			message: `pushed ${commit.hash.slice(0, 7)} to ${after[0].task_key}`,
		});
		await recordChanges(db, { projectId, before, after, actor: { id: null, name: author.slice(0, 100) } });
		return after;
	});

exports.handleGitWebhook = async (req, res) => {
	const { projectId } = req.params;
	const { rows } = await pool.query("SELECT webhook_secret FROM public.projects WHERE id = $1", [projectId]);
	if (!isAuthentic(req, rows[0]?.webhook_secret)) throw new HttpError(401, "Invalid webhook signature");

	const payload = req.body || {};
	const commits = Array.isArray(payload.commits) ? payload.commits : [];
	const branch = String(payload.ref || "").replace("refs/heads/", "") || null;
	const linked = [];

	for (const c of commits) {
		const { keys, status } = parseCommitMessage(String(c.message || ""));
		if (keys.length === 0 || !c.id) continue;
		const { rows: issues } = await pool.query(
			"SELECT id, task_key FROM public.tasks WHERE project_id = $1 AND task_key = ANY($2)",
			[projectId, keys],
		);
		const author = c.author?.name || "Git";
		const url = /^https?:\/\//.test(c.url || "") ? c.url : null;
		const commit = { hash: String(c.id).slice(0, 12), message: c.message, branch, url };

		for (const issue of issues) {
			const after = await linkCommit(projectId, issue.id, commit, status, author);
			if (!after) continue;
			emitToProject(projectId, "issues:updated", { issues: after });
			emitToProject(projectId, "issue:detail", { taskId: issue.id });
			linked.push({ key: issue.task_key, commit: commit.hash, status });
		}
	}
	res.json({ received: commits.length, linked });
};

exports.parseCommitMessage = parseCommitMessage;
