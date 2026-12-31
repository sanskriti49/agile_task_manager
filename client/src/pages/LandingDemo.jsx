import { useState } from "react";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import Avatar from "../ui/Avatar";
import { PriorityIcon, StatusIcon, TypeIcon } from "../ui/icons";
import { Points, Tag } from "../issue/bits";
import { Parsed } from "../board/Parsed";
import { parseQuickAdd, STATUSES } from "../lib/issues";

const PEOPLE = [
	{ id: "p1", name: "Aria Chen" },
	{ id: "p2", name: "Sam Okafor" },
	{ id: "p3", name: "Leo Marsh" },
];
const COLUMNS = STATUSES.filter((s) => ["todo", "inprogress", "done"].includes(s.id));

const issue = (n, status, title, fields = {}) => ({
	id: `demo-${n}`,
	key: `APP-${n}`,
	status,
	title,
	type: "task",
	priority: "medium",
	assigned_to: null,
	story_points: 0,
	tags: [],
	...fields,
});
const START = [
	issue(41, "todo", "Remember the last filter on each board", { assigned_to: "p2", story_points: 3 }),
	issue(43, "todo", "Receipts show the wrong time zone", { type: "bug", priority: "high", tags: ["billing"], story_points: 2 }),
	issue(38, "inprogress", "Let people sign in with a passkey", { type: "story", priority: "high", assigned_to: "p1", tags: ["auth"], story_points: 5 }),
	issue(36, "done", "Make search work from any page", { assigned_to: "p3", story_points: 3 }),
];

/** The shorthand parser, icons and drag and drop here are the ones the app uses. */
export default function LandingDemo() {
	const [issues, setIssues] = useState(START);
	const [text, setText] = useState("Checkout fails on Safari !urgent @aria #billing 3pt /bug");
	const [next, setNext] = useState(44);
	const { title, fields } = parseQuickAdd(text, { members: PEOPLE });

	const add = (e) => {
		e.preventDefault();
		if (!title) return;
		setIssues([issue(next, "todo", title, fields), ...issues]);
		setNext(next + 1);
		setText("");
	};

	const onDragEnd = ({ draggableId, destination }) => {
		if (!destination) return;
		const moved = { ...issues.find((i) => i.id === draggableId), status: destination.droppableId };
		const rest = issues.filter((i) => i.id !== draggableId);
		const column = rest.filter((i) => i.status === moved.status);
		const before = column[destination.index];
		const at = before ? rest.indexOf(before) : rest.length;
		setIssues([...rest.slice(0, at), moved, ...rest.slice(at)]);
	};

	return (
		<div className="rounded-xl bg-page p-3 text-ink shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] sm:p-5">
			<form onSubmit={add} className="rounded-lg border-2 border-ink px-3.5 py-2.5 focus-within:border-accent">
				<div className="flex items-center gap-3">
					<input
						value={text}
						onChange={(e) => setText(e.target.value)}
						maxLength={120}
						aria-label="Try typing an issue"
						placeholder="Type an issue and press Enter"
						className="min-w-0 flex-1 bg-transparent text-base"
					/>
					<button type="submit" className="rounded-md bg-ink px-3 py-1.5 font-semibold text-page hover:opacity-85">
						Add
					</button>
				</div>
				<div className="min-h-6">
					<Parsed fields={fields} members={PEOPLE} />
				</div>
			</form>
			<DragDropContext onDragEnd={onDragEnd}>
				<div className="mt-3 grid gap-3 sm:grid-cols-3">
					{COLUMNS.map((c) => {
						const cards = issues.filter((i) => i.status === c.id);
						return (
							<div key={c.id}>
								<h3 className="flex h-9 items-center gap-2 px-1 font-semibold">
									<StatusIcon status={c.id} /> {c.label} <span className="font-normal text-faint">{cards.length}</span>
								</h3>
								<Droppable droppableId={c.id}>
									{(provided, { isDraggingOver }) => (
										<div
											ref={provided.innerRef}
											{...provided.droppableProps}
											className={`min-h-16 rounded-lg p-1.5 sm:min-h-64 ${isDraggingOver ? "bg-hover" : "bg-sunk"}`}
										>
											{cards.map((i, index) => {
												const person = PEOPLE.find((p) => p.id === i.assigned_to);
												return (
													<Draggable key={i.id} draggableId={i.id} index={index}>
														{(drag, { isDragging }) => (
															<div
																ref={drag.innerRef}
																{...drag.draggableProps}
																{...drag.dragHandleProps}
																className={`mb-2 rounded-lg border border-line bg-raised p-3 ${isDragging ? "shadow-pop" : ""}`}
															>
																<div className="flex items-start gap-2">
																	<p className="min-w-0 flex-1 break-words leading-snug">{i.title}</p>
																	<Avatar name={person?.name} size={22} />
																</div>
																<div className="mt-2.5 flex h-5 items-center gap-2 text-xs text-faint">
																	<TypeIcon type={i.type} size={14} /> {i.key}
																	<PriorityIcon priority={i.priority} size={14} />
																	{i.tags.slice(0, 1).map((t) => (
																		<Tag key={t}>{t}</Tag>
																	))}
																	<span className="ml-auto">
																		<Points value={i.story_points} />
																	</span>
																</div>
															</div>
														)}
													</Draggable>
												);
											})}
											{provided.placeholder}
										</div>
									)}
								</Droppable>
							</div>
						);
					})}
				</div>
			</DragDropContext>
		</div>
	);
}
