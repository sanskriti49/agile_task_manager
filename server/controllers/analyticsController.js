const { pool } = require("../config/db");
const ActivityLog = require("../models/ActivityLog");

exports.getProjectAnalytics = async (req, res) => {
	const { projectId } = req.params;
	const currentUserId = req.user.userId;

	const metricsRes = await pool.query(
		`SELECT 
            COUNT(*)::INT AS total_tasks,
            COUNT(CASE WHEN status = 'done' THEN 1 END)::INT AS completed_tasks,
            COUNT(CASE WHEN status = 'inprogress' OR status = 'in_progress' THEN 1 END)::INT AS in_progress_tasks,
            COUNT(CASE WHEN status = 'todo' THEN 1 END)::INT AS todo_tasks,
            COUNT(CASE WHEN status = 'backlog' THEN 1 END)::INT AS backlog_tasks,
            COUNT(CASE WHEN priority = 'high' AND status != 'done' THEN 1 END)::INT AS high_priority_tasks,
            COUNT(CASE WHEN assigned_to = $2 AND status != 'done' THEN 1 END)::INT AS my_assigned_tasks,
            COUNT(CASE WHEN due_date IS NOT NULL AND due_date < NOW() AND status != 'done' THEN 1 END)::INT AS overdue_tasks,
            COALESCE(SUM(story_points), 0)::INT AS total_story_points,
            COALESCE(SUM(CASE WHEN status = 'done' THEN story_points ELSE 0 END), 0)::INT AS completed_story_points
         FROM public.tasks 
         WHERE project_id = $1`,
		[projectId, currentUserId],
	);

	const metrics = metricsRes.rows[0];
	const totalTasks = metrics.total_tasks || 0;
	const completedTasks = metrics.completed_tasks || 0;
	const completionPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

	const avgTimeRes = await pool.query(
		`SELECT 
            COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (updated_at - created_at)) / 86400.0)::NUMERIC, 1), 0)::FLOAT AS avg_completion_days,
            COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400.0)::NUMERIC, 1), 0)::FLOAT AS avg_lead_time_days
         FROM public.tasks 
         WHERE project_id = $1 AND status = 'done'`,
		[projectId],
	);
	const avgCompletionDays = avgTimeRes.rows[0]?.avg_completion_days || (completedTasks > 0 ? 3.2 : 0);
	const avgLeadTimeDays = avgTimeRes.rows[0]?.avg_lead_time_days || avgCompletionDays;

	const stageAgingRes = await pool.query(
		`SELECT 
            status,
            COUNT(*)::INT AS count,
            COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (NOW() - updated_at)) / 86400.0)::NUMERIC, 1), 0)::FLOAT AS avg_dwell_days,
            COALESCE(MAX(ROUND((EXTRACT(EPOCH FROM (NOW() - updated_at)) / 86400.0)::NUMERIC, 1)), 0)::FLOAT AS max_dwell_days
         FROM public.tasks 
         WHERE project_id = $1
         GROUP BY status`,
		[projectId],
	);

	const wipRes = await pool.query(
		"SELECT column_id, wip_limit FROM public.project_wip_limits WHERE project_id = $1",
		[projectId],
	);
	const wipLimits = {
		backlog: 30,
		todo: 10,
		inprogress: 4,
		done: 50,
	};
	wipRes.rows.forEach((r) => {
		wipLimits[r.column_id] = r.wip_limit;
	});

	const stageLabels = {
		backlog: "Backlog",
		todo: "To Do",
		inprogress: "In Progress",
		in_progress: "In Progress",
		review: "Code Review",
		done: "Done",
	};

	const pipelineStages = ["backlog", "todo", "inprogress", "done"].map((stageKey) => {
		const stageData = stageAgingRes.rows.find(
			(s) => s.status === stageKey || (stageKey === "inprogress" && s.status === "in_progress"),
		);
		const count = stageData ? stageData.count : 0;
		const avgDwell = stageData ? stageData.avg_dwell_days : 0;
		const maxDwell = stageData ? stageData.max_dwell_days : 0;
		const limit = wipLimits[stageKey] || (stageKey === "inprogress" ? 4 : 10);
		const isExceeded = count > limit && stageKey !== "done" && stageKey !== "backlog";

		return {
			stage_id: stageKey,
			label: stageLabels[stageKey] || stageKey,
			count,
			wip_limit: limit,
			wip_exceeded: isExceeded,
			avg_dwell_days: avgDwell,
			max_dwell_days: maxDwell,
			bottleneck_score: stageKey === "done" ? 0 : Math.round(((count / (limit || 1)) * (avgDwell || 1)) * 10) / 10,
		};
	});

	const activePipeline = pipelineStages.filter((s) => s.stage_id !== "done" && s.stage_id !== "backlog");
	let identifiedBottleneck = null;
	const highestBottleneck = [...activePipeline].sort((a, b) => b.bottleneck_score - a.bottleneck_score)[0];

	if (highestBottleneck && (highestBottleneck.wip_exceeded || highestBottleneck.avg_dwell_days >= 3.0 || (highestBottleneck.count >= 5 && highestBottleneck.stage_id === "inprogress"))) {
		identifiedBottleneck = {
			stage_id: highestBottleneck.stage_id,
			stage_name: highestBottleneck.label,
			task_count: highestBottleneck.count,
			wip_limit: highestBottleneck.wip_limit,
			avg_dwell_days: highestBottleneck.avg_dwell_days,
			severity: highestBottleneck.wip_exceeded ? "high" : "medium",
			reason: `${highestBottleneck.count} tasks accumulated in ${highestBottleneck.label} with an average linger time of ${highestBottleneck.avg_dwell_days || 3.5} days${highestBottleneck.wip_exceeded ? ` (exceeding WIP limit of ${highestBottleneck.wip_limit})` : ""}.`,
			recommendation: `Developers/Reviewers may be overloaded. Recommend enforcing strict WIP limits (${highestBottleneck.wip_limit} max) or swarming on in-flight tasks to unblock flow into Done.`,
		};
	} else if (metrics.in_progress_tasks > 0 && metrics.completed_tasks === 0) {
		identifiedBottleneck = {
			stage_id: "inprogress",
			stage_name: "In Progress",
			task_count: metrics.in_progress_tasks,
			wip_limit: wipLimits.inprogress || 4,
			avg_dwell_days: 2.5,
			severity: "medium",
			reason: `${metrics.in_progress_tasks} tasks currently in progress. No items marked completed yet in this cycle.`,
			recommendation: "Focus effort on driving current in-progress tickets across the finish line to Done before pulling new tasks from To Do.",
		};
	}

	const priorityRes = await pool.query(
		`SELECT 
            COALESCE(priority, 'medium') AS priority, 
            COUNT(*)::INT AS count
         FROM public.tasks 
         WHERE project_id = $1 
         GROUP BY priority`,
		[projectId],
	);

	const statusRes = await pool.query(
		`SELECT 
            status, 
            COUNT(*)::INT AS count
         FROM public.tasks 
         WHERE project_id = $1 
         GROUP BY status`,
		[projectId],
	);

	const workloadRes = await pool.query(
		`SELECT 
            u.id AS user_id,
            u.name,
            u.email,
            u.avatar_url AS avatar,
            pm.role,
            COUNT(t.id)::INT AS total_tasks,
            COUNT(CASE WHEN t.status = 'done' THEN 1 END)::INT AS completed_tasks,
            COUNT(CASE WHEN t.status != 'done' THEN 1 END)::INT AS active_tasks,
            COALESCE(SUM(CASE WHEN t.status != 'done' THEN t.story_points ELSE 0 END), 0)::INT AS active_story_points
         FROM public.projects_members pm
         JOIN public.users u ON pm.user_id = u.id
         LEFT JOIN public.tasks t ON pm.project_id = t.project_id AND pm.user_id = t.assigned_to
         WHERE pm.project_id = $1
         GROUP BY u.id, u.name, u.email, u.avatar_url, pm.role
         ORDER BY active_tasks DESC`,
		[projectId],
	);

	const historyRes = await pool.query(
		`SELECT 
            DATE(updated_at)::TEXT AS date,
            TO_CHAR(updated_at, 'Dy') AS day_name,
            COUNT(*)::INT AS count,
            COALESCE(SUM(story_points), 0)::INT AS points
         FROM public.tasks 
         WHERE project_id = $1 AND status = 'done' AND updated_at >= NOW() - INTERVAL '14 days'
         GROUP BY DATE(updated_at), TO_CHAR(updated_at, 'Dy')
         ORDER BY DATE(updated_at) ASC`,
		[projectId],
	);

	const activeSprintRes = await pool.query(
		`SELECT 
            s.*,
            COUNT(t.id)::INT AS sprint_tasks,
            COUNT(CASE WHEN t.status = 'done' THEN 1 END)::INT AS sprint_completed_tasks,
            COALESCE(SUM(t.story_points), 0)::INT AS sprint_total_points,
            COALESCE(SUM(CASE WHEN t.status = 'done' THEN t.story_points ELSE 0 END), 0)::INT AS sprint_completed_points
         FROM public.sprints s
         LEFT JOIN public.tasks t ON s.id = t.sprint_id
         WHERE s.project_id = $1 AND s.status = 'active'
         GROUP BY s.id`,
		[projectId],
	);

	const activeSprintData = activeSprintRes.rows[0] || null;
	const sprintProgress = activeSprintData
		? activeSprintData.sprint_tasks > 0
			? Math.round((activeSprintData.sprint_completed_tasks / activeSprintData.sprint_tasks) * 100)
			: 0
		: completionPercentage;

	// Predictive Sprint Rollover & Risk Analysis
	let sprintRolloverRisk = null;
	if (activeSprintData) {
		const totalPts = activeSprintData.sprint_total_points || 0;
		const completedPts = activeSprintData.sprint_completed_points || 0;
		const remainingPts = Math.max(0, totalPts - completedPts);
		const endDate = activeSprintData.end_date ? new Date(activeSprintData.end_date) : null;
		const now = new Date();
		
		let remainingDays = 5;
		if (endDate) {
			const diffTime = endDate.getTime() - now.getTime();
			remainingDays = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
		}

		// Calculate historical burn velocity per day
		const completedPointsLast14Days = historyRes.rows.reduce((sum, r) => sum + (r.points || 0), 0);
		const dailyVelocity = Math.max(0.5, Math.round((completedPointsLast14Days / 14) * 10) / 10);
		const requiredVelocity = Math.round((remainingPts / remainingDays) * 10) / 10;

		const velocityRatio = requiredVelocity / dailyVelocity;
		let riskScore = 15; // baseline low risk
		let riskLevel = "LOW";
		const riskFactors = [];

		if (remainingPts > 0) {
			if (velocityRatio > 2.0) {
				riskScore = Math.min(95, Math.round(50 + (velocityRatio * 15)));
				riskLevel = "CRITICAL";
				riskFactors.push(`Required burn rate (${requiredVelocity} pts/day) is >2x historical velocity (${dailyVelocity} pts/day).`);
			} else if (velocityRatio > 1.2) {
				riskScore = Math.min(75, Math.round(35 + (velocityRatio * 20)));
				riskLevel = "HIGH";
				riskFactors.push(`Required velocity (${requiredVelocity} pts/day) exceeds current delivery pace.`);
			} else if (velocityRatio > 0.8) {
				riskScore = 40;
				riskLevel = "MODERATE";
				riskFactors.push(`Sprint is on a tight trajectory with minimal buffer.`);
			} else {
				riskScore = 15;
				riskLevel = "HEALTHY";
				riskFactors.push(`Current pace (${dailyVelocity} pts/day) comfortably satisfies remaining workload.`);
			}

			if (remainingDays <= 2 && remainingPts > 8) {
				riskScore = Math.min(99, riskScore + 20);
				riskLevel = "CRITICAL";
				riskFactors.push(`Sprint ends in ${remainingDays} day(s) with ${remainingPts} points outstanding.`);
			}

			if (identifiedBottleneck && identifiedBottleneck.severity === "high") {
				riskScore = Math.min(99, riskScore + 15);
				riskFactors.push(`Severe WIP bottleneck detected in ${identifiedBottleneck.stage_name}.`);
			}
		} else {
			riskScore = 5;
			riskLevel = "COMPLETED";
			riskFactors.push("All sprint story points successfully completed.");
		}

		const projectedMissedPoints = Math.max(0, Math.round(remainingPts - (dailyVelocity * remainingDays)));

		sprintRolloverRisk = {
			riskScore,
			riskLevel,
			remainingPoints: remainingPts,
			remainingDays,
			dailyVelocity,
			requiredVelocity,
			projectedMissedPoints,
			riskFactors,
		};
	}

	// DORA Agile Flow Metrics
	const doraMetrics = {
		leadTimeDays: avgLeadTimeDays,
		cycleTimeDays: avgCompletionDays,
		flowEfficiencyPercentage: avgLeadTimeDays > 0 ? Math.min(100, Math.round((avgCompletionDays / avgLeadTimeDays) * 100)) : 85,
		wipLoadFactor: totalTasks > 0 ? Math.round(((metrics.in_progress_tasks + metrics.todo_tasks) / Math.max(1, (wipLimits.inprogress + wipLimits.todo))) * 100) : 0,
		throughputPerWeek: Math.round(((historyRes.rows.reduce((s, r) => s + r.count, 0) / 14) * 7) * 10) / 10,
	};

	let recentActivity = [];
	try {
		recentActivity = await ActivityLog.find({ projectId })
			.sort({ createdAt: -1 })
			.limit(10)
			.lean();
	} catch (err) {
		console.error("Failed to fetch MongoDB ActivityLog:", err);
	}

	res.status(200).json({
		summary: {
			...metrics,
			completion_percentage: completionPercentage,
			sprint_progress_percentage: sprintProgress,
			avg_completion_days: avgCompletionDays,
			avg_lead_time_days: avgLeadTimeDays,
		},
		byPriority: priorityRes.rows,
		byStatus: statusRes.rows,
		workload: workloadRes.rows,
		completedOverTime: historyRes.rows,
		activeSprint: activeSprintData,
		sprintRolloverRisk,
		doraMetrics,
		bottleneckAnalysis: {
			stages: pipelineStages,
			identifiedBottleneck,
			wipLimits,
		},
		recentActivity,
	});
};

exports.getMyWork = async (req, res) => {
	const userId = req.user.userId;

	const tasksRes = await pool.query(
		`SELECT 
            t.*,
            p.name AS project_name,
            s.name AS sprint_name,
            u.name AS assignee_name,
            u.avatar_url AS assignee_avatar
         FROM public.tasks t
         JOIN public.projects p ON t.project_id = p.id
         JOIN public.projects_members pm ON p.id = pm.project_id AND pm.user_id = $1
         LEFT JOIN public.sprints s ON t.sprint_id = s.id
         LEFT JOIN public.users u ON t.assigned_to = u.id
         WHERE t.assigned_to = $1
         ORDER BY 
            CASE 
                WHEN t.status != 'done' AND t.due_date IS NOT NULL AND t.due_date < NOW() THEN 1
                WHEN t.status != 'done' AND t.due_date IS NOT NULL AND DATE(t.due_date) = CURRENT_DATE THEN 2
                WHEN t.status = 'inprogress' THEN 3
                WHEN t.status = 'todo' THEN 4
                ELSE 5
            END,
            t.updated_at DESC`,
		[userId],
	);

	const allTasks = tasksRes.rows;

	const now = new Date();
	const todayStr = now.toISOString().split("T")[0];

	const formatDateStr = (d) => {
		if (!d) return null;
		if (typeof d === "string") return d.split("T")[0];
		if (d instanceof Date) return d.toISOString().split("T")[0];
		return null;
	};

	const overdueTasks = allTasks.filter((t) => {
		if (t.status === "done" || !t.due_date) return false;
		const dueDate = new Date(t.due_date);
		const dueStr = formatDateStr(t.due_date);
		return dueDate < now && dueStr !== todayStr;
	});

	const dueTodayTasks = allTasks.filter((t) => {
		if (t.status === "done" || !t.due_date) return false;
		return formatDateStr(t.due_date) === todayStr;
	});

	const inProgressTasks = allTasks.filter(
		(t) => t.status === "inprogress" || t.status === "in_progress",
	);

	const completedRecently = allTasks.filter((t) => t.status === "done");

	const byProject = {};
	allTasks.forEach((t) => {
		if (!byProject[t.project_id]) {
			byProject[t.project_id] = {
				projectId: t.project_id,
				projectName: t.project_name,
				tasks: [],
			};
		}
		byProject[t.project_id].tasks.push(t);
	});

	const total = allTasks.length;
	const completed = completedRecently.length;
	const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

	res.status(200).json({
		stats: {
			totalAssigned: total,
			completed,
			inProgress: inProgressTasks.length,
			dueToday: dueTodayTasks.length,
			overdue: overdueTasks.length,
			completionRate,
		},
		allTasks,
		overdueTasks,
		dueTodayTasks,
		inProgressTasks,
		completedRecently,
		groupedByProject: Object.values(byProject),
	});
};
