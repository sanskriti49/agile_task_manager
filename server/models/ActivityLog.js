const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema(
	{
		// The outbox event's id, so delivering an event twice writes it once.
		_id: { type: String, required: true },
		projectId: {
			type: String,
			required: true,
			index: true,
		},
		taskId: {
			type: String,
			required: false,
			default: null,
			index: true,
		},
		userId: {
			// Null for changes made by the git webhook rather than a person.
			type: String,
			default: null,
		},
		userName: {
			type: String,
			default: "Unknown",
		},
		action: {
			type: String,
			enum: [
				"TASK_CREATED",
				"TASK_UPDATED",
				"TASK_DELETED",
				"STATUS_CHANGE",
				"ASSIGNMENT_CHANGE",
				"PRIORITY_CHANGE",
				"COMMENT_ADDED",
				"COMMENT_DELETED",
				"PROJECT_MEMBER_ADDED",
				"PROJECT_MEMBER_REMOVED",
				"SPRINT_CREATED",
				"SPRINT_STARTED",
				"SPRINT_COMPLETED",
				"SUBTASK_CREATED",
				"SUBTASK_UPDATED",
				"SUBTASK_DELETED",
				"DEPENDENCY_ADDED",
				"DEPENDENCY_REMOVED",
				"LABEL_ADDED",
				"GIT_COMMIT_LINKED",
				"ATTACHMENT_ADDED",
				"ATTACHMENT_DELETED",
			],
			required: true,
		},
		message: {
			type: String,
			default: "",
		},
		oldValue: {
			type: mongoose.Schema.Types.Mixed,
		},
		newValue: {
			type: mongoose.Schema.Types.Mixed,
		},
	},
	{
		timestamps: { createdAt: true, updatedAt: false },
	},
);
activityLogSchema.index({ projectId: 1, createdAt: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);
