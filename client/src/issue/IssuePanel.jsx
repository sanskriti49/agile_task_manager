import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Ellipsis, GitBranch, Link2, Trash2, X } from "lucide-react";
import { useDeleteIssues, useIssue, useIssues, useProject, useSprints, useUpdateIssues } from "../lib/queries";
import { branchName, canEdit, PRIORITIES, statusLabel, TYPES } from "../lib/issues";
import { formatDay, isOverdue } from "../lib/dates";
import { useHotkeys, useOpenIssue } from "../lib/hooks";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import { PriorityIcon, StatusIcon, TypeIcon } from "../ui/icons";
import { ConfirmDialog, Empty, Failed, IconButton, Loading, Menu, MenuItem, MenuSeparator } from "../ui/controls";
import {
	AssigneePicker,
	LabelPicker,
	PointsPicker,
	PriorityPicker,
	SprintPicker,
	StatusPicker,
	TypePicker,
} from "./pickers";
import { Tag } from "./bits";
import Description from "./Description";
import Discussion from "./Discussion";
import { Attachments, Commits, Links, Subtasks } from "./Sections";

const copy = async (text, message) => {
	try {
		await navigator.clipboard.writeText(text);
		toast(message);
	} catch {
		toast.error("Your browser blocked copying");
	}
};

function Title({ issue, editable, onSave }) {
	const [draft, setDraft] = useState(null);
	const save = () => {
		const next = draft?.replace(/\s+/g, " ").trim();
		if (next && next !== issue.title) onSave(next);
		setDraft(null);
	};
	return (
		<textarea
			value={draft ?? issue.title}
			readOnly={!editable}
			onChange={(e) => setDraft(e.target.value)}
			onBlur={save}
			onKeyDown={(e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					e.currentTarget.blur();
				}
				if (e.key === "Escape") {
					e.stopPropagation();
					setDraft(null);
				}
			}}
			rows={1}
			maxLength={255}
			aria-label="Title"
			className={`-mx-2 w-[calc(100%+1rem)] resize-none rounded-md bg-transparent px-2 py-1 text-xl font-semibold leading-snug tracking-tight [field-sizing:content] ${editable ? "hover:bg-hover focus:bg-transparent" : ""}`}
		/>
	);
}

function Property({ label, children }) {
	return (
		<div className="flex min-h-8 items-center">
			<dt className="w-24 shrink-0 text-mid">{label}</dt>
			<dd className="min-w-0 flex-1">{children}</dd>
		</div>
	);
}

function Properties({ issue, project, sprints, issues, editable, update }) {
	const field = (name) => ({ value: issue[name], onChange: (v) => update({ [name]: v }), disabled: !editable });
	const row = (children, extra = "") => (
		<Chip bare className={`-ml-2 ${editable ? "" : "pointer-events-none"} ${extra}`} disabled={!editable}>
			{children}
		</Chip>
	);
	const sprint = sprints.find((s) => s.id === issue.sprint_id);
	return (
		<dl>
			<Property label="Status">
				<StatusPicker {...field("status")} trigger={row(<><StatusIcon status={issue.status} /> {statusLabel(issue.status)}</>)} />
			</Property>
			<Property label="Assignee">
				<AssigneePicker
					members={project.members}
					{...field("assigned_to")}
					trigger={row(
						<>
							<Avatar name={issue.assignee_name} src={issue.assignee_avatar} size={18} />
							{issue.assignee_name || <span className="text-faint">Unassigned</span>}
						</>,
					)}
				/>
			</Property>
			<Property label="Priority">
				<PriorityPicker
					{...field("priority")}
					trigger={row(<><PriorityIcon priority={issue.priority} /> {PRIORITIES.find((p) => p.id === issue.priority)?.label}</>)}
				/>
			</Property>
			<Property label="Type">
				<TypePicker {...field("type")} trigger={row(<><TypeIcon type={issue.type} /> {TYPES.find((t) => t.id === issue.type)?.label}</>)} />
			</Property>
			<Property label="Sprint">
				<SprintPicker sprints={sprints} {...field("sprint_id")} trigger={row(sprint?.name || <span className="text-faint">No sprint</span>)} />
			</Property>
			<Property label="Estimate">
				<PointsPicker
					{...field("story_points")}
					trigger={row(
						issue.story_points ? `${issue.story_points} points` : <span className="text-faint">No estimate</span>,
					)}
				/>
			</Property>
			<Property label="Due">
				<input
					type="date"
					value={issue.due_date || ""}
					disabled={!editable}
					aria-label="Due date"
					onChange={(e) => update({ due_date: e.target.value || null })}
					className={`-ml-2 h-7 rounded-md bg-transparent px-2 text-[13px] enabled:hover:bg-hover ${
						isOverdue(issue) ? "font-medium text-danger" : issue.due_date ? "" : "text-faint"
					}`}
				/>
			</Property>
			<Property label="Labels">
				<LabelPicker
					issues={issues}
					{...field("tags")}
					trigger={row(
						issue.tags.length ? issue.tags.map((t) => <Tag key={t}>{t}</Tag>) : <span className="text-faint">None</span>,
						"h-auto! min-h-7 flex-wrap py-1",
					)}
				/>
			</Property>
		</dl>
	);
}

function Panel({ issue, projectId, onClose }) {
	const { data: project } = useProject(projectId);
	const { data: sprints = [] } = useSprints(projectId);
	const { data: issues = [] } = useIssues(projectId);
	const { data: detail, error, refetch } = useIssue(issue.id);
	const updateIssues = useUpdateIssues(projectId);
	const remove = useDeleteIssues(projectId);
	const { open } = useOpenIssue();
	const [confirming, setConfirming] = useState(false);
	const editable = Boolean(canEdit(project?.role));
	const update = (patch) => updateIssues(issue.id, patch);

	const link = `${window.location.origin}/p/${projectId}/board?issue=${issue.task_key}`;

	return (
		<>
			<header className="flex h-13 shrink-0 items-center gap-1 border-b border-line pl-5 pr-3">
				<TypeIcon type={issue.type} />
				<span className="ml-1 mr-auto tabular-nums text-mid">{issue.task_key}</span>
				<IconButton label="Copy link" onClick={() => copy(link, "Link copied")}>
					<Link2 size={16} />
				</IconButton>
				<Menu
					trigger={
						<button type="button" aria-label="Issue options" className="grid size-7 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink pointer-coarse:size-9">
							<Ellipsis size={16} />
						</button>
					}
				>
					<MenuItem icon={<GitBranch />} onSelect={() => copy(branchName(issue), "Branch name copied")}>
						Copy branch name
					</MenuItem>
					{editable && (
						<>
							<MenuSeparator />
							<MenuItem icon={<Trash2 />} danger onSelect={() => setConfirming(true)}>
								Delete issue
							</MenuItem>
						</>
					)}
				</Menu>
				<IconButton label="Close" keys="Esc" onClick={onClose}>
					<X size={17} />
				</IconButton>
			</header>
			<div className="flex-1 space-y-6 overflow-y-auto px-5 pb-10 pt-4">
				<Title issue={issue} editable={editable} onSave={(title) => update({ title })} />
				{project && (
					<Properties issue={issue} project={project} sprints={sprints} issues={issues} editable={editable} update={update} />
				)}
				{error ? (
					<Failed error={error} retry={refetch} />
				) : detail && project ? (
					<>
						<section>
							<h3 className="mb-1 font-semibold">Description</h3>
							<Description issue={detail} editable={editable} />
						</section>
						<Subtasks issue={detail} editable={editable} />
						<Links issue={detail} issues={issues} editable={editable} onOpen={open} />
						<Attachments issue={detail} editable={editable} />
						<Commits commits={detail.gitCommits} />
						<Discussion issue={detail} project={project} editable={editable} />
						<p className="border-t border-line pt-3 text-xs text-faint">
							Created {detail.creator_name && `by ${detail.creator_name} `}on {formatDay(detail.created_at.slice(0, 10))}
						</p>
					</>
				) : (
					<Loading rows={4} />
				)}
			</div>
			<ConfirmDialog
				open={confirming}
				onClose={() => setConfirming(false)}
				title={`Delete ${issue.task_key}?`}
				description="Its comments, subtasks and files go with it. This can't be undone."
				action="Delete issue"
				onConfirm={() => {
					setConfirming(false);
					onClose();
					remove.mutate([issue.id]);
				}}
			/>
		</>
	);
}

/** Sits beside the page on wide screens, so the board stays usable, and over it on narrow ones. */
export default function IssuePanel() {
	const { issueKey, projectId, close } = useOpenIssue();
	const { data: issues, error } = useIssues(issueKey ? projectId : undefined);
	useHotkeys({ Escape: () => (issueKey ? close() : false) });

	useEffect(() => {
		if (issueKey) document.getElementById("issue-panel")?.focus({ preventScroll: true });
	}, [issueKey]);

	if (!issueKey || !projectId) return null;
	const issue = issues?.find((i) => i.task_key === issueKey);

	return (
		<aside
			id="issue-panel"
			tabIndex={-1}
			aria-label={issueKey}
			className="fixed inset-0 z-30 flex flex-col bg-page max-xl:shadow-pop sm:left-auto sm:w-[460px] xl:static xl:z-auto xl:shrink-0 xl:border-l xl:border-line"
		>
			{issue ? (
				<Panel key={issue.id} issue={issue} projectId={projectId} onClose={close} />
			) : (
				<>
					<div className="flex justify-end p-3">
						<IconButton label="Close" onClick={close}>
							<X size={17} />
						</IconButton>
					</div>
					{error ? (
						<Failed error={error} />
					) : issues ? (
						<Empty title={`${issueKey} isn't here`}>It may have been deleted, or belong to another project.</Empty>
					) : (
						<div className="px-5">
							<Loading />
						</div>
					)}
				</>
			)}
		</aside>
	);
}
