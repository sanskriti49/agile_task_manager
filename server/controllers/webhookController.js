const { pool } = require("../config/db");
const ActivityLog = require("../models/ActivityLog");

/**
 * Parses commit messages to extract task keys and status transition commands.
 * Formats supported:
 * - "FLX-101: Implement oauth flow"
 * - "[FLX-101] Fix auth token bug status:done"
 * - "fixes FLX-101" / "resolves FLX-101" / "closes FLX-101"
 */
function parseCommitMessage(message) {
	const taskKeyRegex = /\b([A-Z0-9]+-\d+)\b/gi;
	const matches = [];
	let match;

	while ((match = taskKeyRegex.exec(message)) !== null) {
		matches.push(match[1].toUpperCase());
	}

	const uniqueKeys = [...new Set(matches)];

	// Check for explicit status command e.g. "status:done" or "status:in_progress"
	let targetStatus = null;
	const statusMatch = /status:(done|inprogress|in_progress|todo|backlog)/i.exec(message);
	if (statusMatch) {
		targetStatus = statusMatch[1].toLowerCase() === "inprogress" ? "in_progress" : statusMatch[1].toLowerCase();
	} else if (/\b(fixes|resolves|closes|closed|fixed)\s+([A-Z0-9]+-\d+)\b/i.test(message)) {
		targetStatus = "done";
	} else if (/\b(starts|working on|wip)\s+([A-Z0-9]+-\d+)\b/i.test(message)) {
		targetStatus = "in_progress";
	}

	return { taskKeys: uniqueKeys, targetStatus };
}

/**
 * Handle incoming GitHub / GitLab push webhook
 */
exports.handleGitWebhook = async (req, res) => {
	try {
		const payload = req.body || {};
		const commits = payload.commits || (payload.commit ? [payload.commit] : []);
		const branch = payload.ref ? payload.ref.replace("refs/heads/", "") : (payload.branch || "main");
		const repositoryName = payload.repository?.full_name || payload.project?.path_with_namespace || "Repository";

		const results = [];

		for (const c of commits) {
			const commitHash = c.id || c.hash || c.sha || "HEAD";
			const commitMessage = c.message || "";
			const authorName = c.author?.name || c.author_name || "Git Committer";
			const commitUrl = c.url || (payload.repository?.html_url ? `${payload.repository.html_url}/commit/${commitHash}` : null);

			const { taskKeys, targetStatus } = parseCommitMessage(commitMessage);

			for (const taskKey of taskKeys) {
				// Find task by task_key
				const taskRes = await pool.query(
					"SELECT id, project_id, title, status FROM public.tasks WHERE task_key = $1",
					[taskKey]
				);

				if (taskRes.rows.length > 0) {
					const task = taskRes.rows[0];

					// Record commit link
					const insertRes = await pool.query(
						`INSERT INTO public.task_git_commits
                            (task_id, commit_hash, commit_message, author_name, branch, commit_url)
                         VALUES ($1, $2, $3, $4, $5, $6)
                         RETURNING *`,
						[task.id, commitHash.substring(0, 12), commitMessage, authorName, branch, commitUrl]
					);

					// Apply status update if specified
					let updatedStatus = task.status;
					if (targetStatus && targetStatus !== task.status) {
						await pool.query(
							`UPDATE public.tasks 
                             SET status = $1, 
                                 completed_at = CASE WHEN $1 = 'done' THEN NOW() ELSE completed_at END,
                                 started_at = CASE WHEN $1 = 'in_progress' AND started_at IS NULL THEN NOW() ELSE started_at END,
                                 updated_at = NOW() 
                             WHERE id = $2`,
							[targetStatus, task.id]
						);
						updatedStatus = targetStatus;
					}

					// Log to Mongo
					try {
						await ActivityLog.create({
							workspaceId: task.project_id,
							userId: null,
							userName: authorName,
							action: "GIT_COMMIT_LINKED",
							target: `Linked commit ${commitHash.substring(0, 7)} to "${task.title}"`,
							metadata: {
								taskId: task.id,
								taskKey,
								commitHash,
								branch,
								targetStatus,
							},
						});
					} catch (logErr) {}

					// Emit realtime socket event
					const io = req.app.get("io");
					if (io) {
						io.to(task.project_id).emit("task_git_linked", {
							taskId: task.id,
							taskKey,
							commit: insertRes.rows[0],
							status: updatedStatus,
						});
					}

					results.push({
						taskKey,
						taskId: task.id,
						statusUpdatedTo: targetStatus,
						commit: commitHash.substring(0, 7),
					});
				}
			}
		}

		res.status(200).json({
			message: `Processed ${commits.length} commit(s)`,
			linkedTasks: results,
			repository: repositoryName,
		});
	} catch (error) {
		console.error("Webhook processing error:", error);
		res.status(500).json({ message: "Failed to process git webhook", error: error.message });
	}
};

/**
 * Simulate manual commit link from UI / CLI helper
 */
exports.simulateCommitLink = async (req, res) => {
	try {
		const { taskId } = req.params;
		const { commitHash, commitMessage, authorName, branch } = req.body;

		const taskRes = await pool.query(
			"SELECT id, project_id, title, task_key, status FROM public.tasks WHERE id = $1",
			[taskId]
		);

		if (taskRes.rows.length === 0) {
			return res.status(404).json({ message: "Task not found" });
		}

		const task = taskRes.rows[0];
		const hash = commitHash || Math.random().toString(16).substring(2, 10);
		const message = commitMessage || `[${task.task_key || "FLX-1"}] update logic`;
		const author = authorName || req.user?.name || "Developer";
		const br = branch || "feat/quick-fix";

		const insertRes = await pool.query(
			`INSERT INTO public.task_git_commits
                (task_id, commit_hash, commit_message, author_name, branch, commit_url)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
			[task.id, hash, message, author, br, `https://github.com/org/repo/commit/${hash}`]
		);

		const { targetStatus } = parseCommitMessage(message);
		if (targetStatus && targetStatus !== task.status) {
			await pool.query(
				`UPDATE public.tasks 
                 SET status = $1, 
                     completed_at = CASE WHEN $1 = 'done' THEN NOW() ELSE completed_at END,
                     started_at = CASE WHEN $1 = 'in_progress' AND started_at IS NULL THEN NOW() ELSE started_at END,
                     updated_at = NOW() 
                 WHERE id = $2`,
				[targetStatus, task.id]
			);
		}

		const io = req.app.get("io");
		if (io) {
			io.to(task.project_id).emit("task_git_linked", {
				taskId: task.id,
				taskKey: task.task_key,
				commit: insertRes.rows[0],
				status: targetStatus || task.status,
			});
		}

		res.status(201).json(insertRes.rows[0]);
	} catch (error) {
		console.error("Error linking manual commit:", error);
		res.status(500).json({ message: "Failed to link commit" });
	}
};
