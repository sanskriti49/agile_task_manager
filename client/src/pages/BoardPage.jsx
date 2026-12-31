import { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DragDropContext, Droppable } from "@hello-pangea/dnd";
import { ChevronDown, Rows3 } from "lucide-react";
import { PageHeader } from "../ui/Page";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import Picker from "../ui/Picker";
import { PriorityIcon, StatusIcon } from "../ui/icons";
import { Button, Empty, Failed } from "../ui/controls";
import Card from "../board/Card";
import FilterBar from "../board/FilterBar";
import QuickAdd from "../board/QuickAdd";
import { CompleteSprint } from "../board/SprintDialogs";
import { useFilters } from "../board/useFilters";
import { useIssues, useMoveIssue, useProject, useSprints, useUpdateIssues } from "../lib/queries";
import { canEdit, PRIORITIES, STATUSES, sumPoints } from "../lib/issues";
import { daysUntil, plural } from "../lib/dates";
import { useHotkeys, useOpenIssue } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";

const RECENT_DAYS = 14;
const NO_MEMBERS = [];

const timeLeft = (sprint) => {
	if (!sprint.end_date) return "";
	const days = daysUntil(sprint.end_date);
	if (days < 0) return `${plural(-days, "day")} over`;
	return days === 0 ? "ends today" : `${plural(days, "day")} left`;
};

/** The sprint's issues, or everything open plus what was finished lately. */
const inScope = (issues, sprintId) => {
	if (sprintId) return issues.filter((i) => i.sprint_id === sprintId);
	// Every issue ever finished would bury the column.
	const cutoff = new Date();
	cutoff.setDate(cutoff.getDate() - RECENT_DAYS);
	return issues.filter((i) => i.status !== "done" || new Date(i.completed_at) > cutoff);
};

/** Split issues into swimlanes. One nameless lane when not grouping. */
const toLanes = (issues, group, members) => {
	if (group === "assignee") {
		return [
			...members.map((m) => ({
				id: m.id,
				label: m.name,
				icon: <Avatar name={m.name} src={m.avatar_url} size={20} />,
				patch: { assigned_to: m.id },
				issues: issues.filter((i) => i.assigned_to === m.id),
			})),
			{ id: "none", label: "Unassigned", icon: <Avatar size={20} />, patch: { assigned_to: null }, issues: issues.filter((i) => !i.assigned_to) },
		].filter((lane) => lane.issues.length > 0);
	}
	if (group === "priority") {
		return PRIORITIES.map((p) => ({
			id: p.id,
			label: p.label,
			icon: <PriorityIcon priority={p.id} />,
			patch: { priority: p.id },
			issues: issues.filter((i) => i.priority === p.id),
		})).filter((lane) => lane.issues.length > 0);
	}
	return [{ id: "all", patch: {}, issues }];
};

function ColumnHead({ status, issues, limit }) {
	const over = limit && issues.length > limit;
	return (
		<h2 className="flex h-9 items-center gap-2 px-1">
			<StatusIcon status={status.id} />
			<span className="font-semibold">{status.label}</span>
			<span className={`tabular-nums ${over ? "font-semibold text-danger" : "text-faint"}`}>
				{issues.length}
			</span>
			{limit && <span className={`text-xs ${over ? "font-semibold text-danger" : "text-faint"}`}>{over ? `over the limit of ${limit}` : `max ${limit}`}</span>}
			<span className="ml-auto text-xs tabular-nums text-faint">{sumPoints(issues) > 0 && `${sumPoints(issues)} pt`}</span>
		</h2>
	);
}

export default function BoardPage() {
	const { id: projectId } = useParams();
	const me = useAuthStore((s) => s.user?.id);
	const { data: project, error } = useProject(projectId);
	const { data: issues, error: issuesError, refetch } = useIssues(projectId);
	const { data: sprints } = useSprints(projectId);
	const filters = useFilters();
	const { issueKey, open } = useOpenIssue();
	const update = useUpdateIssues(projectId);
	const move = useMoveIssue(projectId);
	const [completing, setCompleting] = useState(false);
	const [collapsed, setCollapsed] = useState([]);

	const members = project?.members || NO_MEMBERS;
	const editable = Boolean(canEdit(project?.role));
	const sprint = sprints?.find((s) => s.status === "active");
	const inSprint = Boolean(sprint) && filters.view !== "all";
	const sprintId = inSprint ? sprint.id : null;
	const columns = inSprint ? STATUSES.slice(1) : STATUSES;

	const scope = inScope(issues || [], sprintId);
	const visible = scope.filter(filters.matches);
	const lanes = toLanes(visible, filters.group, members);

	const onDragEnd = ({ draggableId, source, destination }) => {
		if (!destination) return;
		if (source.droppableId === destination.droppableId && source.index === destination.index) return;
		const issue = issues.find((i) => i.id === draggableId);
		const [laneId, status] = destination.droppableId.split("::");
		const lane = lanes.find((l) => l.id === laneId);
		if (!issue || !lane) return;
		const list = lane.issues.filter((i) => i.status === status && i.id !== issue.id);
		const patch = { status, ...lane.patch };
		for (const [key, value] of Object.entries(patch)) if (issue[key] === value) delete patch[key];
		move(issue, patch, list, destination.index);
	};

	// Keyboard: the current card is the focused one, or the one open in the panel.
	const openId = issues?.find((i) => i.task_key === issueKey)?.id;
	const currentId = () => document.activeElement?.closest?.("[data-card]")?.dataset.card || openId;
	const step = (dx, dy) => () => {
		const grid = columns
			.map((c) => [...document.querySelectorAll(`[data-card][data-status="${c.id}"]`)])
			.filter((cards) => cards.length > 0);
		if (grid.length === 0) return false;
		const at = currentId();
		let x = grid.findIndex((cards) => cards.some((c) => c.dataset.card === at));
		let y = x < 0 ? 0 : grid[x].findIndex((c) => c.dataset.card === at);
		if (x < 0) x = 0;
		else {
			x = Math.min(grid.length - 1, Math.max(0, x + dx));
			y = Math.min(grid[x].length - 1, Math.max(0, y + dy));
		}
		const card = grid[x][y];
		card.focus();
		card.scrollIntoView({ block: "nearest", inline: "nearest" });
		if (issueKey) open(issues.find((i) => i.id === card.dataset.card));
	};
	const withCurrent = (fn) => () => {
		const issue = editable && visible.find((i) => i.id === currentId());
		if (!issue) return false;
		fn(issue);
		// The card may be redrawn in another column; keep hold of it.
		setTimeout(() => document.querySelector(`[data-card="${issue.id}"]`)?.focus(), 60);
	};
	const shift = (by) =>
		withCurrent((issue) => {
			const next = columns[columns.findIndex((c) => c.id === issue.status) + by];
			if (next) update(issue.id, { status: next.id });
		});
	useHotkeys({
		j: step(0, 1),
		k: step(0, -1),
		l: step(1, 0),
		h: step(-1, 0),
		i: withCurrent((issue) => update(issue.id, { assigned_to: issue.assigned_to === me ? null : me })),
		"]": shift(1),
		"[": shift(-1),
	});

	const onOpen = useCallback((issue) => open(issue), [open]);

	if (error || issuesError) return <Failed error={error || issuesError} retry={refetch} />;
	const loading = !issues || !sprints || !project;
	const done = scope.filter((i) => i.status === "done");
	const usesPoints = sumPoints(scope) > 0;
	const grid = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` };

	return (
		<>
			<PageHeader
				title={inSprint ? sprint.name : "Board"}
				meta={
					inSprint && (
						<span className="flex flex-wrap items-center gap-x-3 text-[13px]">
							<span className={daysUntil(sprint.end_date) < 0 ? "text-danger" : ""}>{timeLeft(sprint)}</span>
							<span className="flex items-center gap-2 tabular-nums">
								<progress
									value={usesPoints ? sumPoints(done) : done.length}
									max={(usesPoints ? sumPoints(scope) : scope.length) || 1}
									aria-label="Sprint progress"
									className="h-1.5 w-24 overflow-hidden rounded-full max-sm:hidden [&::-moz-progress-bar]:bg-(--c-done) [&::-webkit-progress-bar]:bg-hover [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-(--c-done)"
								/>
								{usesPoints ? `${sumPoints(done)} of ${sumPoints(scope)} points` : `${done.length} of ${scope.length} issues`}
							</span>
						</span>
					)
				}
			>
				{inSprint && editable && <Button onClick={() => setCompleting(true)}>Complete sprint</Button>}
			</PageHeader>
			{inSprint && sprint.goal && <p className="-mt-1 px-4 pb-3 text-mid lg:px-6">{sprint.goal}</p>}

			<FilterBar filters={filters} members={members} issues={scope}>
				{sprint && (
					<Picker
						align="end"
						value={inSprint ? "" : "all"}
						onChange={(view) => filters.set({ view })}
						options={[
							{ value: "", label: "Active sprint" },
							{ value: "all", label: "All open issues" },
						]}
						trigger={
							<Chip className="h-8!">
								{inSprint ? "Active sprint" : "All open issues"} <ChevronDown size={13} className="text-faint" />
							</Chip>
						}
					/>
				)}
				<Picker
					align="end"
					value={filters.group}
					onChange={(group) => filters.set({ group })}
					options={[
						{ value: "", label: "No grouping" },
						{ value: "assignee", label: "Assignee" },
						{ value: "priority", label: "Priority" },
					]}
					trigger={
						<Chip className="h-8!">
							<Rows3 size={14} className="text-faint" />
							{{ assignee: "By assignee", priority: "By priority" }[filters.group] || "Group"}
						</Chip>
					}
				/>
			</FilterBar>

			{!loading && issues.length === 0 && editable && (
				<p className="px-4 pb-3 text-mid lg:px-6">
					Type your first issue and press Enter. Coming from Jira?{" "}
					<Link to={`/p/${projectId}/settings`} className="text-accent underline underline-offset-2">
						Import a CSV
					</Link>
				</p>
			)}
			{!loading && !sprint && issues.length > 0 && (
				<p className="px-4 pb-3 text-mid lg:px-6">
					No sprint is running, so this shows every open issue.{" "}
					<Link to={`/p/${projectId}/backlog`} className="text-accent underline underline-offset-2">
						Plan a sprint
					</Link>
				</p>
			)}

			{loading ? (
				<div className="grid gap-4 overflow-hidden px-4 lg:px-6" style={grid} role="status" aria-label="Loading">
					{columns.map((c, i) => (
						<div key={c.id} className="space-y-2 pt-9">
							{Array.from({ length: 4 - (i % 3) }, (_, n) => (
								<div key={n} className="h-20 animate-pulse rounded-lg bg-sunk" />
							))}
						</div>
					))}
				</div>
			) : (
				<div className="relative min-h-0 flex-1 overflow-auto px-4 lg:px-6">
					<DragDropContext onDragEnd={onDragEnd}>
						<div style={{ minWidth: columns.length * 190 }}>
							<div className="sticky top-0 z-10 grid gap-3 bg-page" style={grid}>
								{columns.map((c) => (
									<ColumnHead key={c.id} status={c} issues={visible.filter((i) => i.status === c.id)} limit={project.wipLimits?.[c.id]} />
								))}
							</div>
							{filters.active && visible.length === 0 && (
								<div className="sticky left-0 w-[min(100%,90vw)]">
									<Empty title="Nothing matches these filters" action={<Button onClick={filters.clear}>Clear filters</Button>} />
								</div>
							)}
							{lanes.map((lane) => {
								const closed = collapsed.includes(lane.id);
								return (
									<section key={lane.id} aria-label={lane.label} className={lane.label ? "" : "h-full"}>
										{lane.label && (
											<button
												type="button"
												aria-expanded={!closed}
												onClick={() => setCollapsed(closed ? collapsed.filter((l) => l !== lane.id) : [...collapsed, lane.id])}
												className="sticky left-0 mb-1 mt-2 flex h-8 items-center gap-2 rounded-md px-1 font-semibold hover:bg-hover"
											>
												<ChevronDown size={14} className={`text-faint transition-transform ${closed ? "-rotate-90" : ""}`} />
												{lane.icon} {lane.label}
												<span className="font-normal text-faint">{lane.issues.length}</span>
											</button>
										)}
										{!closed && (
											<div className="grid gap-3" style={grid}>
												{columns.map((c) => {
													const cards = lane.issues.filter((i) => i.status === c.id);
													return (
														<Droppable key={c.id} droppableId={`${lane.id}::${c.id}`}>
															{(provided, { isDraggingOver }) => (
																<div
																	ref={provided.innerRef}
																	{...provided.droppableProps}
																	className={`rounded-lg p-1.5 ${lane.label ? "min-h-20" : "min-h-[calc(100dvh-190px)]"} ${isDraggingOver ? "bg-hover" : "bg-sunk"}`}
																>
																	{cards.map((issue, index) => (
																		<Card
																			key={issue.id}
																			issue={issue}
																			index={index}
																			members={members}
																			editable={editable}
																			selected={issue.id === openId}
																			onOpen={onOpen}
																			onUpdate={update}
																		/>
																	))}
																	{provided.placeholder}
																	{editable && (
																		<QuickAdd
																			projectId={projectId}
																			members={members}
																			autoOpen={issues.length === 0 && c.id === "todo"}
																			defaults={{
																				status: c.id,
																				...lane.patch,
																				...(inSprint && { sprint_id: sprint.id }),
																			}}
																		/>
																	)}
																</div>
															)}
														</Droppable>
													);
												})}
											</div>
										)}
									</section>
								);
							})}
						</div>
					</DragDropContext>
				</div>
			)}
			{completing && (
				<CompleteSprint projectId={projectId} sprint={sprint} issues={issues.filter((i) => i.sprint_id === sprint.id)} onClose={() => setCompleting(false)} />
			)}
		</>
	);
}
