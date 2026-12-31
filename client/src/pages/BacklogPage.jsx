import { memo, useCallback, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { Ban, ChevronDown, Ellipsis, Pencil, Plus, Trash2, X } from "lucide-react";
import { PageHeader } from "../ui/Page";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import { PriorityIcon, StatusIcon, TypeIcon } from "../ui/icons";
import { Button, ConfirmDialog, Empty, Failed, IconButton, Loading, Menu, MenuItem } from "../ui/controls";
import FilterBar from "../board/FilterBar";
import QuickAdd from "../board/QuickAdd";
import { CompleteSprint, SprintForm } from "../board/SprintDialogs";
import { useFilters } from "../board/useFilters";
import { DueDate, Tag } from "../issue/bits";
import { AssigneePicker, PointsPicker, PriorityPicker, SprintPicker, StatusPicker } from "../issue/pickers";
import { api } from "../lib/api";
import { keys, useAction, useDeleteIssues, useIssues, useMoveIssue, useProject, useSprints, useUpdateIssues } from "../lib/queries";
import { canEdit, statusLabel, sumPoints } from "../lib/issues";
import { formatDay, plural } from "../lib/dates";
import { useHotkeys, useOpenIssue } from "../lib/hooks";

const NO_MEMBERS = [];

const Row = memo(function Row({ issue, index, members, editable, open, checked, onOpen, onCheck, onUpdate }) {
	const icon = "-m-1 rounded p-1 hover:bg-hover";
	return (
		<Draggable draggableId={issue.id} index={index} isDragDisabled={!editable}>
			{(provided, { isDragging }) => (
				<div
					ref={provided.innerRef}
					{...provided.draggableProps}
					{...provided.dragHandleProps}
					role="group"
					tabIndex={0}
					aria-label={`${issue.task_key} ${issue.title}`}
					onClick={() => onOpen(issue)}
					onKeyDown={(e) => {
						if (e.key === "Enter" && e.target === e.currentTarget) onOpen(issue);
						else provided.dragHandleProps?.onKeyDown?.(e);
					}}
					className={`group flex h-10 cursor-pointer select-none items-center gap-2.5 border-b border-line px-2 last:border-b-0 ${
						checked || open ? "bg-accent-soft" : "bg-page hover:bg-side"
					} ${isDragging ? "rounded-md shadow-pop" : ""}`}
				>
					{editable && (
						<input
							type="checkbox"
							checked={checked}
							aria-label={`Select ${issue.task_key}`}
							onClick={(e) => {
								e.stopPropagation();
								onCheck(issue.id, e.shiftKey);
							}}
							onChange={() => {}}
							className={`size-3.5 shrink-0 accent-(--c-accent) ${checked ? "" : "opacity-50 focus-visible:opacity-100 group-hover:opacity-100"}`}
						/>
					)}
					<PriorityPicker
						value={issue.priority}
						disabled={!editable}
						onChange={(priority) => onUpdate(issue.id, { priority })}
						trigger={
							<button type="button" aria-label={`Priority: ${issue.priority}`} title={`Priority: ${issue.priority}`} className={icon}>
								<PriorityIcon priority={issue.priority} />
							</button>
						}
					/>
					<span className="flex w-24 shrink-0 items-center gap-1.5 whitespace-nowrap tabular-nums text-faint max-sm:hidden">
						<TypeIcon type={issue.type} size={14} /> {issue.task_key}
					</span>
					<StatusPicker
						value={issue.status}
						disabled={!editable}
						onChange={(status) => onUpdate(issue.id, { status })}
						trigger={
							<button type="button" aria-label={`Status: ${statusLabel(issue.status)}`} title={statusLabel(issue.status)} className={icon}>
								<StatusIcon status={issue.status} />
							</button>
						}
					/>
					<span className={`min-w-0 flex-1 truncate ${issue.status === "done" ? "text-faint" : ""}`}>{issue.title}</span>
					<span className="flex shrink-0 items-center gap-1.5 max-lg:hidden">
						{issue.tags.slice(0, 2).map((t) => (
							<Tag key={t}>{t}</Tag>
						))}
					</span>
					{issue.open_blockers > 0 && issue.status !== "done" && (
						<span className="flex shrink-0 items-center gap-1 text-xs font-medium text-danger">
							<Ban size={12} aria-hidden="true" /> <span className="max-md:sr-only">Blocked</span>
						</span>
					)}
					<span className="shrink-0 max-md:hidden">
						<DueDate issue={issue} />
					</span>
					<PointsPicker
						align="end"
						value={issue.story_points}
						disabled={!editable}
						onChange={(story_points) => onUpdate(issue.id, { story_points })}
						trigger={
							<button
								type="button"
								aria-label={issue.story_points ? `Estimate: ${issue.story_points}` : "Add an estimate"}
								title={issue.story_points ? plural(issue.story_points, "story point") : "Add an estimate"}
								className="h-6 min-w-7 shrink-0 rounded bg-sunk px-1 text-xs tabular-nums text-mid hover:bg-hover"
							>
								{issue.story_points || "–"}
							</button>
						}
					/>
					<AssigneePicker
						align="end"
						members={members}
						value={issue.assigned_to}
						disabled={!editable}
						onChange={(assigned_to) => onUpdate(issue.id, { assigned_to })}
						trigger={
							<button type="button" aria-label={`Assignee: ${issue.assignee_name || "nobody"}`} title={issue.assignee_name || "Assign someone"} className="shrink-0 rounded-full">
								<Avatar name={issue.assignee_name} src={issue.assignee_avatar} size={22} />
							</button>
						}
					/>
				</div>
			)}
		</Draggable>
	);
});

function Totals({ issues }) {
	const points = (status) => sumPoints(issues.filter((i) => status.includes(i.status)));
	const parts = [
		["To do", points(["backlog", "todo"]), "var(--c-todo)"],
		["In progress", points(["inprogress", "inreview"]), "var(--c-inprogress)"],
		["Done", points(["done"]), "var(--c-done)"],
	].filter(([, n]) => n > 0);
	return (
		<span className="flex items-center gap-3 text-[13px] tabular-nums text-mid max-md:hidden">
			{parts.map(([label, n, color]) => (
				<span key={label} title={`${label}: ${plural(n, "point")}`} className="flex items-center gap-1.5">
					<span className="size-2 rounded-full" style={{ background: color }} aria-hidden="true" />
					<span className="sr-only">{label}</span>
					{n} pt
				</span>
			))}
		</span>
	);
}

/** Actions on everything selected, in reach at the bottom of the screen. */
function BulkBar({ ids, members, sprints, onUpdate, onDelete, onClear }) {
	const [confirming, setConfirming] = useState(false);
	const apply = (patch) => onUpdate(ids, patch);
	return (
		<div className="pointer-events-none sticky bottom-4 z-20 flex justify-center px-4">
			<div role="toolbar" aria-label="Selected issues" className="pop pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-lg bg-raised p-2 shadow-pop">
				<span className="px-2 font-medium tabular-nums">{ids.length} selected</span>
				<SprintPicker sprints={sprints} onChange={(sprint_id) => apply({ sprint_id })} trigger={<Chip>Sprint</Chip>} />
				<StatusPicker onChange={(status) => apply({ status })} trigger={<Chip>Status</Chip>} />
				<AssigneePicker members={members} onChange={(assigned_to) => apply({ assigned_to })} trigger={<Chip>Assignee</Chip>} />
				<PriorityPicker onChange={(priority) => apply({ priority })} trigger={<Chip>Priority</Chip>} />
				<PointsPicker onChange={(story_points) => apply({ story_points })} trigger={<Chip>Estimate</Chip>} />
				<IconButton label="Delete" onClick={() => setConfirming(true)}>
					<Trash2 size={15} />
				</IconButton>
				<IconButton label="Clear selection" keys="Esc" onClick={onClear}>
					<X size={16} />
				</IconButton>
			</div>
			<ConfirmDialog
				open={confirming}
				onClose={() => setConfirming(false)}
				title={`Delete ${plural(ids.length, "issue")}?`}
				description="Comments, subtasks and files go with them. This can't be undone."
				action={`Delete ${plural(ids.length, "issue")}`}
				onConfirm={() => {
					setConfirming(false);
					onDelete(ids);
				}}
			/>
		</div>
	);
}

export default function BacklogPage() {
	const { id: projectId } = useParams();
	const { data: project, error } = useProject(projectId);
	const { data: issues, error: issuesError, refetch } = useIssues(projectId);
	const { data: sprints } = useSprints(projectId);
	const filters = useFilters();
	const { issueKey, open } = useOpenIssue();
	const update = useUpdateIssues(projectId);
	const move = useMoveIssue(projectId);
	const removeIssues = useDeleteIssues(projectId);
	const removeSprint = useAction((id) => api.del(`/projects/${projectId}/sprints/${id}`), {
		invalidate: [keys.sprints(projectId), keys.issues(projectId)],
	});
	const [selected, setSelected] = useState([]);
	const [collapsed, setCollapsed] = useState([]);
	const [dialog, setDialog] = useState(null); // { mode, sprint }

	const members = project?.members || NO_MEMBERS;
	const editable = Boolean(canEdit(project?.role));
	const openSprints = useMemo(
		() =>
			(sprints || [])
				.filter((s) => s.status !== "completed")
				.sort((a, b) => (b.status === "active") - (a.status === "active") || new Date(a.created_at) - new Date(b.created_at)),
		[sprints],
	);
	const running = openSprints.find((s) => s.status === "active");

	const sections = useMemo(() => {
		const all = [...openSprints.map((sprint) => ({ id: sprint.id, sprint })), { id: "backlog", sprint: null }];
		return all.map((section) => {
			const mine = (issues || []).filter((i) =>
				section.sprint ? i.sprint_id === section.id : !i.sprint_id && i.status !== "done",
			);
			return { ...section, total: mine, issues: mine.filter(filters.matches) };
		});
	}, [openSprints, issues, filters]);

	const order = useMemo(() => sections.flatMap((s) => s.issues.map((i) => i.id)), [sections]);
	const present = selected.filter((id) => order.includes(id));
	const onCheck = useCallback(
		(id, range) =>
			setSelected((prev) => {
				if (range && prev.length) {
					const [a, b] = [order.indexOf(prev.at(-1)), order.indexOf(id)].sort((x, y) => x - y);
					return [...new Set([...prev.filter((p) => p !== id), ...order.slice(a, b + 1).filter((x) => x !== id), id])];
				}
				return prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id];
			}),
		[order],
	);
	const onOpen = useCallback((issue) => open(issue), [open]);
	// While something is selected, Escape clears that and leaves the panel open.
	useHotkeys({ Escape: () => (present.length ? setSelected([]) : false) });

	const onDragEnd = ({ draggableId, source, destination }) => {
		if (!destination) return;
		const sprint_id = destination.droppableId === "backlog" ? null : destination.droppableId;
		const changed = source.droppableId !== destination.droppableId;
		if (changed && present.includes(draggableId) && present.length > 1) return update(present, { sprint_id });
		if (!changed && source.index === destination.index) return;
		const section = sections.find((s) => s.id === destination.droppableId);
		const issue = issues.find((i) => i.id === draggableId);
		move(issue, changed ? { sprint_id } : {}, section.issues.filter((i) => i.id !== draggableId), destination.index);
	};

	if (error || issuesError) return <Failed error={error || issuesError} retry={refetch} />;

	return (
		<>
			<PageHeader title="Backlog">
				{editable && (
					<Button onClick={() => setDialog({ mode: "create" })}>
						<Plus size={15} /> New sprint
					</Button>
				)}
			</PageHeader>
			<FilterBar filters={filters} members={members} issues={issues} />
			<div className="relative min-h-0 flex-1 overflow-y-auto px-4 pb-16 lg:px-6">
				{!issues || !sprints || !project ? (
					<Loading rows={10} />
				) : (
					<DragDropContext onDragEnd={onDragEnd}>
						{sections.map(({ id, sprint, total, issues: shown }) => {
							const closed = collapsed.includes(id);
							return (
								<section key={id} className="mb-6" aria-label={sprint?.name || "Not in a sprint"}>
									<div className="sticky top-0 z-10 flex min-h-11 items-center gap-3 bg-page py-1.5">
										<button
											type="button"
											aria-expanded={!closed}
											onClick={() => setCollapsed(closed ? collapsed.filter((c) => c !== id) : [...collapsed, id])}
											className="-ml-1 flex min-w-0 items-center gap-1.5 rounded-md px-1 py-1 font-semibold hover:bg-hover"
										>
											<ChevronDown size={15} className={`shrink-0 text-faint transition-transform ${closed ? "-rotate-90" : ""}`} />
											<span className="truncate">{sprint?.name || "Not in a sprint"}</span>
										</button>
										<span className="shrink-0 text-[13px] text-mid">
											{sprint?.status === "active" && <span className="font-medium text-good">Active, </span>}
											{sprint?.start_date && sprint.end_date && (
												<span className="max-sm:hidden">
													{formatDay(sprint.start_date)} to {formatDay(sprint.end_date)},{" "}
												</span>
											)}
											{plural(total.length, "issue")}
										</span>
										<div className="ml-auto flex items-center gap-2">
											<Totals issues={total} />
											{sprint && editable && (
												<>
													{sprint.status === "active" ? (
														<Button size="sm" onClick={() => setDialog({ mode: "complete", sprint })}>
															Complete
														</Button>
													) : (
														running ? (
															<span className="text-[13px] text-faint max-md:hidden">Can start once {running.name} is completed</span>
														) : (
															<Button size="sm" variant={total.length ? "primary" : "default"} disabled={!total.length} onClick={() => setDialog({ mode: "start", sprint })}>
																Start sprint
															</Button>
														)
													)}
													<Menu
														trigger={
															<button type="button" aria-label={`${sprint.name} options`} className="grid size-7 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink">
																<Ellipsis size={16} />
															</button>
														}
													>
														<MenuItem icon={<Pencil />} onSelect={() => setDialog({ mode: "edit", sprint })}>
															Edit sprint
														</MenuItem>
														{sprint.status === "planned" && (
															<MenuItem icon={<Trash2 />} danger onSelect={() => removeSprint.mutate(sprint.id)}>
																Delete, keep its issues
															</MenuItem>
														)}
													</Menu>
												</>
											)}
										</div>
									</div>
									{sprint?.goal && !closed && <p className="mb-2 text-mid">{sprint.goal}</p>}
									{!closed && (
										<Droppable droppableId={id}>
											{(provided, { isDraggingOver }) => (
												<div className={`rounded-lg border ${isDraggingOver ? "border-accent" : "border-line"}`}>
													<div ref={provided.innerRef} {...provided.droppableProps} className="min-h-2 overflow-hidden rounded-lg">
														{shown.map((issue, index) => (
															<Row
																key={issue.id}
																issue={issue}
																index={index}
																members={members}
																editable={editable}
																open={issue.task_key === issueKey}
																checked={present.includes(issue.id)}
																onOpen={onOpen}
																onCheck={onCheck}
																onUpdate={update}
															/>
														))}
														{provided.placeholder}
														{shown.length === 0 && !isDraggingOver && (
															<p className="px-3 py-2.5 text-faint">
																{total.length
																	? "Nothing here matches the filters"
																	: sprint
																		? "Drag issues here, or tick them below and choose Sprint"
																		: "Nothing waiting"}
															</p>
														)}
													</div>
													{editable && (
														<div className="border-t border-line p-1">
															<QuickAdd
																projectId={projectId}
																members={members}
																defaults={sprint ? { sprint_id: sprint.id, status: "todo" } : { status: "backlog" }}
															/>
														</div>
													)}
												</div>
											)}
										</Droppable>
									)}
								</section>
							);
						})}
						{issues.length === 0 && (
							<Empty title="No issues yet">Write a title above and press Enter, or import a CSV from Jira in Settings.</Empty>
						)}
					</DragDropContext>
				)}
				{present.length > 0 && (
					<BulkBar
						ids={present}
						members={members}
						sprints={openSprints}
						onUpdate={update}
						onDelete={(ids) => {
							setSelected([]);
							removeIssues.mutate(ids);
						}}
						onClear={() => setSelected([])}
					/>
				)}
			</div>
			{dialog?.mode === "complete" ? (
				<CompleteSprint projectId={projectId} sprint={dialog.sprint} issues={issues.filter((i) => i.sprint_id === dialog.sprint.id)} onClose={() => setDialog(null)} />
			) : (
				dialog && (
					<SprintForm
						projectId={projectId}
						{...dialog}
						issues={issues.filter((i) => i.sprint_id === dialog.sprint?.id)}
						onClose={() => setDialog(null)}
					/>
				)
			)}
		</>
	);
}
