import { useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { ChevronDown, Tag as TagIcon } from "lucide-react";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import Picker from "../ui/Picker";
import { PriorityIcon, StatusIcon, TypeIcon } from "../ui/icons";
import { Button, Dialog, Empty } from "../ui/controls";
import {
	AssigneePicker,
	LabelPicker,
	PointsPicker,
	PriorityPicker,
	SprintPicker,
	StatusPicker,
	TypePicker,
} from "../issue/pickers";
import { useCreateIssue, useIssues, useProject, useProjects, useSprints } from "../lib/queries";
import { canEdit, parseQuickAdd, PRIORITIES, statusLabel, TYPES } from "../lib/issues";
import { useOpenIssue, useProjectId } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";
import { useUiStore } from "../store/useUiStore";
import { MOD } from "../lib/platform";

const BLANK = {
	type: "task",
	priority: "medium",
	assigned_to: null,
	story_points: 0,
	due_date: null,
	tags: [],
};

function Form({ defaults, onClose }) {
	const me = useAuthStore((s) => s.user?.id);
	const routeProject = useProjectId();
	const onBoard = useLocation().pathname.endsWith("/board");
	const { open } = useOpenIssue();
	const { data: projects = [] } = useProjects();
	const editable = projects.filter((p) => canEdit(p.role));
	const { title: givenTitle = "", projectId: givenProject, ...givenFields } = defaults;

	const [chosenProject, setProject] = useState(givenProject || routeProject);
	const projectId = editable.some((p) => p.id === chosenProject) ? chosenProject : editable[0]?.id;
	const { data: project } = useProject(projectId);
	const { data: sprints = [] } = useSprints(projectId);
	const { data: issues = [] } = useIssues(projectId);
	const members = project?.members || [];

	const [text, setText] = useState(givenTitle);
	const [description, setDescription] = useState("");
	const [picked, setPicked] = useState(givenFields);
	const [again, setAgain] = useState(false);
	const titleRef = useRef(null);
	const create = useCreateIssue();

	// On the board, a new issue belongs in the sprint you are looking at.
	const active = sprints.find((s) => s.status === "active");
	const sprint_id = "sprint_id" in picked ? picked.sprint_id : (onBoard && active?.id) || null;
	const { title, fields } = parseQuickAdd(text, { members, me });
	const issue = {
		...BLANK,
		sprint_id,
		status: sprint_id || onBoard ? "todo" : "backlog",
		...picked,
		...fields,
		tags: [...new Set([...(picked.tags || []), ...(fields.tags || [])])],
	};
	const set = (patch) => setPicked((prev) => ({ ...prev, ...patch }));
	const assignee = members.find((m) => m.id === issue.assigned_to);
	const sprint = sprints.find((s) => s.id === issue.sprint_id);

	const submit = (e) => {
		e?.preventDefault();
		if (!title || !projectId || create.isPending) return;
		create.mutate(
			{ ...issue, title, description, projectId },
			{
				onSuccess: (made) => {
					toast(`${made.task_key} created`, { action: { label: "Open", onClick: () => open(made) } });
					if (!again) return onClose();
					// Keep the properties: a run of related issues usually shares them.
					setText("");
					setDescription("");
					titleRef.current?.focus();
				},
			},
		);
	};

	return (
		<form
			onSubmit={submit}
			onKeyDown={(e) => {
				if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit(e);
			}}
		>
			{editable.length > 1 && (
				<div className="-mt-1 mb-3">
					<Picker
						value={projectId}
						onChange={(id) => {
							setProject(id);
							setPicked(({ type, priority, story_points, due_date }) =>
								Object.fromEntries(
									Object.entries({ type, priority, story_points, due_date }).filter(([, v]) => v !== undefined),
								),
							);
						}}
						options={editable.map((p) => ({ value: p.id, label: p.name, hint: p.key }))}
						placeholder="Project"
						trigger={
							<Chip>
								{project?.name || "Project"} <ChevronDown size={13} className="text-faint" />
							</Chip>
						}
					/>
				</div>
			)}
			<input
				ref={titleRef}
				autoFocus
				value={text}
				onChange={(e) => setText(e.target.value)}
				maxLength={255}
				aria-label="Title"
				placeholder="What needs doing?"
				className="w-full bg-transparent text-lg font-semibold placeholder:font-normal"
			/>
			<textarea
				value={description}
				onChange={(e) => setDescription(e.target.value)}
				aria-label="Description"
				placeholder="Add details (optional)"
				rows={4}
				className="mt-2 max-h-60 w-full resize-none bg-transparent leading-relaxed [field-sizing:content] pointer-coarse:text-base"
			/>
			<div className="mt-3 flex flex-wrap gap-1.5">
				<StatusPicker
					value={issue.status}
					onChange={(status) => set({ status })}
					trigger={
						<Chip>
							<StatusIcon status={issue.status} /> {statusLabel(issue.status)}
						</Chip>
					}
				/>
				<TypePicker
					value={issue.type}
					onChange={(type) => set({ type })}
					trigger={
						<Chip>
							<TypeIcon type={issue.type} /> {TYPES.find((t) => t.id === issue.type).label}
						</Chip>
					}
				/>
				<PriorityPicker
					value={issue.priority}
					onChange={(priority) => set({ priority })}
					trigger={
						<Chip>
							<PriorityIcon priority={issue.priority} /> {PRIORITIES.find((p) => p.id === issue.priority).label}
						</Chip>
					}
				/>
				<AssigneePicker
					members={members}
					value={issue.assigned_to}
					onChange={(assigned_to) => set({ assigned_to })}
					trigger={
						<Chip>
							<Avatar name={assignee?.name} src={assignee?.avatar_url} size={16} /> {assignee?.name || "Assignee"}
						</Chip>
					}
				/>
				<SprintPicker
					sprints={sprints}
					value={issue.sprint_id}
					onChange={(id) => set({ sprint_id: id, ...(!id && issue.status === "todo" && { status: "backlog" }) })}
					trigger={<Chip>{sprint?.name || "No sprint"}</Chip>}
				/>
				<PointsPicker
					value={issue.story_points}
					onChange={(story_points) => set({ story_points })}
					trigger={<Chip>{issue.story_points ? `${issue.story_points} pt` : "Estimate"}</Chip>}
				/>
				<LabelPicker
					issues={issues}
					value={issue.tags}
					onChange={(tags) => set({ tags })}
					trigger={
						<Chip>
							<TagIcon size={13} className="shrink-0 text-faint" />
							<span className="truncate">{issue.tags.join(", ") || "Labels"}</span>
						</Chip>
					}
				/>
				<label className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong px-2 text-[13px] pointer-coarse:h-9">
					<span className="text-mid">Due</span>
					<input
						type="date"
						value={issue.due_date || ""}
						onChange={(e) => set({ due_date: e.target.value || null })}
						className="bg-transparent"
					/>
				</label>
			</div>
			<p className="mt-3 text-[13px] text-faint">Type !high, @name, #label, 3pt or /bug in the title to fill these in.</p>
			<div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
				<label className="flex items-center gap-2 text-mid">
					<input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} className="accent-(--c-accent)" />
					Create another
				</label>
				<Button type="submit" variant="primary" disabled={!title || !projectId || create.isPending}>
					Create issue <span className="text-xs font-normal opacity-80 pointer-coarse:hidden">{MOD} ↵</span>
				</Button>
			</div>
		</form>
	);
}

export default function CreateIssueDialog() {
	const { create, closeCreate, setNewProject } = useUiStore();
	const { data: projects } = useProjects();
	const nowhere = projects && !projects.some((p) => canEdit(p.role));
	const startProject = () => {
		closeCreate();
		setNewProject(true);
	};
	return (
		<Dialog open={Boolean(create)} onClose={closeCreate} title="New issue" width="max-w-2xl" top>
			{create &&
				(nowhere ? (
					<Empty title="You need a project first" action={<Button variant="primary" onClick={startProject}>New project</Button>}>
						Issues live in a project. Yours are view-only, or you have none yet.
					</Empty>
				) : (
					<Form defaults={create} onClose={closeCreate} />
				))}
		</Dialog>
	);
}
