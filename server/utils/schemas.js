const { z } = require("zod");
const { STATUSES, PRIORITIES, TYPES } = require("../services/issues");

const id = z.guid("Invalid id");
const day = z.iso.date("Use a date like 2026-01-31");
const email = z.string("Email is required").trim().toLowerCase().pipe(z.email("Enter a valid email address"));
const text = (label, max) =>
	z.string(`${label} is required`).trim().min(1, `${label} is required`).max(max, `${label} is too long`);
const projectKey = z
	.string()
	.trim()
	.toUpperCase()
	.regex(/^[A-Z][A-Z0-9]{1,9}$/, "Use 2 to 10 letters or digits, starting with a letter");
const inviteRole = z.enum(["admin", "member", "viewer"]);

const issueFields = {
	title: text("Title", 255),
	description: z.string().max(50_000),
	status: z.enum(STATUSES),
	priority: z.enum(PRIORITIES),
	type: z.enum(TYPES),
	assigned_to: id.nullable(),
	sprint_id: id.nullable(),
	story_points: z.number().int().min(0).max(999),
	due_date: day.nullable(),
	tags: z
		.array(z.string().trim().min(1).max(40))
		.max(20)
		.transform((tags) => [...new Set(tags)]),
};

const issuePatch = z.object(issueFields).partial();
const ids = z.array(id).min(1).max(200);

const sprintFields = {
	name: text("Sprint name", 100),
	goal: z.string().trim().max(2000),
	start_date: day.nullable(),
	end_date: day.nullable(),
};

module.exports = {
	signup: z.object({
		name: text("Name", 100),
		email,
		// bcrypt ignores everything past 72 bytes.
		password: z.string("Password is required").min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
	}),
	login: z.object({ email, password: z.string("Password is required").min(1, "Password is required") }),
	google: z.object({ token: z.string("Token is required").min(1) }),
	profile: z.object({ name: text("Name", 100) }),

	createProject: z.object({
		name: text("Project name", 100),
		description: z.string().trim().max(2000).default(""),
		key: projectKey.optional(),
	}),
	updateProject: z.object({
		name: text("Project name", 100).optional(),
		description: z.string().trim().max(2000).optional(),
		key: projectKey.optional(),
	}),
	wipLimit: z.object({ columnId: z.enum(STATUSES), limit: z.number().int().min(1).max(999).nullable() }),
	addMember: z.object({ email, role: inviteRole.default("member") }),
	memberRole: z.object({ role: inviteRole }),
	invite: z.object({ role: inviteRole.default("member") }),

	createSprint: z.object({ ...sprintFields, name: z.string().trim().max(100) }).partial(),
	updateSprint: z.object(sprintFields).partial(),
	completeSprint: z.object({ moveTo: id.nullable().default(null) }),

	createIssue: z.object({
		id: id.optional(),
		projectId: id,
		...issueFields,
		description: issueFields.description.default(""),
		status: issueFields.status.default("todo"),
		priority: issueFields.priority.default("medium"),
		type: issueFields.type.default("task"),
		assigned_to: issueFields.assigned_to.default(null),
		sprint_id: issueFields.sprint_id.default(null),
		story_points: issueFields.story_points.default(0),
		due_date: issueFields.due_date.default(null),
		tags: issueFields.tags.default([]),
	}),
	updateIssue: issuePatch.extend({ base_description: z.string().max(50_000).optional() }),
	importIssues: z.object({
		issues: z
			.array(
				z.object({
					title: issueFields.title,
					description: issueFields.description.default(""),
					status: issueFields.status.default("backlog"),
					priority: issueFields.priority.default("medium"),
					type: issueFields.type.default("task"),
					story_points: issueFields.story_points.default(0),
					due_date: issueFields.due_date.default(null),
					tags: issueFields.tags.default([]),
					assignee: z.string().trim().max(255).default(""),
				}),
			)
			.min(1, "There is nothing to import")
			.max(1000, "Import up to 1,000 issues at a time"),
	}),
	moveIssue: z.object({
		status: issueFields.status.optional(),
		sprint_id: issueFields.sprint_id.optional(),
		assigned_to: issueFields.assigned_to.optional(),
		priority: issueFields.priority.optional(),
		afterId: id.nullish(),
		beforeId: id.nullish(),
	}),
	bulkUpdate: z.object({ ids, patch: issuePatch.omit({ title: true, description: true }) }),
	bulkDelete: z.object({ ids }),
	comment: z.object({ body: text("Comment", 10_000) }),
	addSubtask: z.object({ title: text("Subtask", 255) }),
	updateSubtask: z.object({ title: text("Subtask", 255).optional(), is_completed: z.boolean().optional() }),
	addDependency: z.object({ dependsOnTaskId: id, dependencyType: z.enum(["blocks", "blocked_by"]).default("blocks") }),

	presign: z.object({
		fileName: text("File name", 255),
		fileType: z.string().max(100).default("application/octet-stream"),
		fileSize: z.number().int().min(0).max(25 * 1024 * 1024, "Files can be up to 25 MB"),
	}),
	recordAttachment: z.object({
		fileName: text("File name", 255),
		fileKey: z.string().min(1).max(500),
		fileSize: z.number().int().min(0),
		mimeType: z.string().max(100).default("application/octet-stream"),
	}),
};
