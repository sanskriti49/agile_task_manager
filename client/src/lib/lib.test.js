import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, readDate, readIssues, readPriority, readStatus } from "./csv.js";
import { branchName, parseQuickAdd, patchIssue } from "./issues.js";

const members = [
	{ id: "1", name: "Aria Chen" },
	{ id: "2", name: "Sam Okafor", avatar_url: "a.png" },
];

test("shorthand in a title is read, and removed from it", () => {
	assert.deepEqual(parseQuickAdd("Fix login !high @aria #auth 3pt /bug", { members }), {
		title: "Fix login",
		fields: { priority: "high", assigned_to: "1", story_points: 3, type: "bug", tags: ["auth"] },
	});
	assert.equal(parseQuickAdd("Mine @me", { members, me: "2" }).fields.assigned_to, "2");
	assert.equal(parseQuickAdd("By surname @okafor", { members }).fields.assigned_to, "2");
});

test("text that only looks like shorthand stays in the title", () => {
	for (const title of ["Email bob@site.com and @nobody", "Wow! Handle 3 points", "Move /api/users to v2", "Ship it !!! #"]) {
		assert.deepEqual(parseQuickAdd(title, { members }), { title, fields: {} });
	}
});

test("optimistic changes match what the server does", () => {
	const issue = { status: "backlog", sprint_id: null, assigned_to: null };
	assert.equal(patchIssue(issue, { sprint_id: "s1" }).status, "todo");
	assert.equal(patchIssue({ status: "todo", sprint_id: "s1" }, { status: "backlog" }).sprint_id, null);
	assert.equal(patchIssue(issue, { assigned_to: "2" }, members).assignee_name, "Sam Okafor");
});

test("CSV quoting, line breaks and the byte order mark", () => {
	assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\nlast,'), [["a", "b"], ['x, "y"', "1\n2"], ["last", ""]]);
});

test("a Jira export becomes issues", () => {
	const { issues, badDates } = readIssues(
		[
			"Summary,Issue Type,Status,Priority,Due date,Labels,Labels,Custom field (Story Points)",
			"Crash on start,Bug,In Progress,Highest,31/Jan/27 12:00 AM,ios,crash,3.0",
			"No date I can trust,Task,Closed,Lowest,03/04/27,,,",
			",Task,To Do,Low,,,,",
		].join("\n"),
	);
	assert.equal(badDates, 1);
	assert.equal(issues.length, 2, "a row without a title is skipped");
	assert.deepEqual(
		{ ...issues[0] },
		{
			title: "Crash on start",
			description: "",
			status: "inprogress",
			priority: "urgent",
			type: "bug",
			story_points: 3,
			due_date: "2027-01-31",
			tags: ["ios", "crash"],
			assignee: "",
		},
	);
	assert.deepEqual([issues[1].status, issues[1].priority, issues[1].due_date], ["done", "low", null]);
	assert.throws(() => readIssues("foo,bar\n1,2"), /No title column/);
});

test("statuses, priorities and dates from other trackers", () => {
	assert.deepEqual(["Selected for Development", "QA", "Backlog", "Won't fix: Closed", "Triage"].map(readStatus), ["todo", "inreview", "backlog", "done", "backlog"]);
	assert.deepEqual(["Blocker", "Major", "", "Trivial"].map(readPriority), ["urgent", "high", "medium", "low"]);
	assert.deepEqual(["2026-02-30", "30-Feb-26", "5 March 2027", "soon"].map(readDate), [null, null, "2027-03-05", null]);
});

test("branch names", () => {
	assert.equal(branchName({ task_key: "APP-7", title: "Don't crash: iOS 18!" }), "app-7-don-t-crash-ios-18");
});
