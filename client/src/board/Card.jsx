import { memo } from "react";
import { Draggable } from "@hello-pangea/dnd";
import { Ban, ListChecks, MessageSquare } from "lucide-react";
import Avatar from "../ui/Avatar";
import { PriorityIcon, TypeIcon } from "../ui/icons";
import { AssigneePicker, PriorityPicker } from "../issue/pickers";
import { DueDate, Points, Tag } from "../issue/bits";
import { PRIORITIES } from "../lib/issues";

function Card({ issue, index, members, editable, selected, onOpen, onUpdate }) {
	const priority = PRIORITIES.find((p) => p.id === issue.priority);
	return (
		<Draggable draggableId={issue.id} index={index} isDragDisabled={!editable}>
			{(provided, { isDragging }) => (
				<article
					ref={provided.innerRef}
					{...provided.draggableProps}
					{...provided.dragHandleProps}
					role="group"
					tabIndex={0}
					aria-label={`${issue.task_key} ${issue.title}`}
					data-card={issue.id}
					data-status={issue.status}
					onClick={() => onOpen(issue)}
					onKeyDown={(e) => {
						if (e.key === "Enter" && e.target === e.currentTarget) onOpen(issue);
						else provided.dragHandleProps?.onKeyDown?.(e);
					}}
					className={`mb-2 cursor-pointer rounded-lg border bg-raised p-3 ${
						selected ? "border-accent" : "border-line hover:border-line-strong"
					} ${isDragging ? "shadow-pop" : ""}`}
				>
					<div className="flex items-start gap-2">
						<p className={`min-w-0 flex-1 break-words leading-snug ${issue.status === "done" ? "text-mid" : ""}`}>{issue.title}</p>
						<AssigneePicker
							members={members}
							value={issue.assigned_to}
							disabled={!editable}
							align="end"
							onChange={(assigned_to) => onUpdate(issue.id, { assigned_to })}
							trigger={
								<button type="button" aria-label={`Assignee: ${issue.assignee_name || "nobody"}`} title={issue.assignee_name || "Assign someone"} className="-m-1 rounded-full p-1">
									<Avatar name={issue.assignee_name} src={issue.assignee_avatar} size={22} />
								</button>
							}
						/>
					</div>
					{issue.tags.length > 0 && (
						<div className="mt-2 flex flex-wrap gap-1">
							{issue.tags.slice(0, 3).map((t) => (
								<Tag key={t}>{t}</Tag>
							))}
							{issue.tags.length > 3 && <span className="text-xs text-faint">+{issue.tags.length - 3}</span>}
						</div>
					)}
					<div className="mt-2.5 flex min-h-5 flex-wrap items-center gap-x-2.5 gap-y-1.5 whitespace-nowrap text-xs text-faint">
						<span className="flex items-center gap-1.5 tabular-nums">
							<TypeIcon type={issue.type} size={14} />
							{issue.task_key}
						</span>
						<PriorityPicker
							value={issue.priority}
							disabled={!editable}
							onChange={(p) => onUpdate(issue.id, { priority: p })}
							trigger={
								<button type="button" aria-label={`Priority: ${priority?.label}`} title={`${priority?.label} priority`}
									// Too small for a finger, and in the way of opening the card.
									className="-m-1 rounded p-1 hover:bg-hover pointer-coarse:pointer-events-none"
								>
									<PriorityIcon priority={issue.priority} size={14} />
								</button>
							}
						/>
						{issue.open_blockers > 0 && issue.status !== "done" && (
							<span className="flex items-center gap-1 font-medium text-danger">
								<Ban size={12} aria-hidden="true" /> Blocked
							</span>
						)}
						<DueDate issue={issue} />
						<span className="ml-auto flex items-center gap-2.5">
							{issue.total_subtasks > 0 && (
								<span className="flex items-center gap-1 tabular-nums" title="Subtasks done">
									<ListChecks size={13} aria-hidden="true" />
									{issue.completed_subtasks}/{issue.total_subtasks}
								</span>
							)}
							{issue.comments_count > 0 && (
								<span className="flex items-center gap-1 tabular-nums" title="Comments">
									<MessageSquare size={12} aria-hidden="true" />
									{issue.comments_count}
								</span>
							)}
							<Points value={issue.story_points} />
						</span>
					</div>
				</article>
			)}
		</Draggable>
	);
}

export default memo(Card);
