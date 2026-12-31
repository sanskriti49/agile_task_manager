import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { ArrowRight, CornerDownLeft, GitCommitHorizontal, MessagesSquare, MousePointer2 } from "lucide-react";
import Avatar from "../ui/Avatar";
import { PriorityIcon, StatusIcon, TypeIcon } from "../ui/icons";
import { Points, Tag } from "../issue/bits";
import { parseQuickAdd, STATUSES } from "../lib/issues";
import { plural } from "../lib/dates";
import { readDraft, saveDraft } from "../lib/draft";

const PEOPLE = [
	{ id: "p1", name: "Aria Chen" },
	{ id: "p2", name: "Sam Okafor" },
	{ id: "p3", name: "Leo Marsh" },
];
const COLUMNS = STATUSES.filter((s) => ["todo", "inprogress", "done"].includes(s.id));
const SHORTHAND = ["!urgent", "@aria", "#billing", "3pt", "/bug"];
const EXAMPLE = "Checkout fails on Safari !urgent @aria /bug";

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
const SAMPLES = [
	issue(41, "todo", "Remember the last filter", { assigned_to: "p2", story_points: 3 }),
	issue(38, "inprogress", "Sign in with a passkey", { type: "story", priority: "high", assigned_to: "p1", story_points: 5 }),
	issue(36, "done", "Search from any page", { assigned_to: "p3", story_points: 3 }),
];
const FIRST = 42;

const isShorthand = (word) => word.trim() && parseQuickAdd(`x ${word}`, { members: PEOPLE }).title === "x";
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const cardAt = (id) => document.querySelector(`[data-demo="${id}"]`);

/** The question's answer box. What Flux understands lights up while you type. */
function Answer({ text, setText, onAdd, onTouch, boxRef }) {
	const words = text.split(/(\s+)/);
	const size = "text-[clamp(1.35rem,3.4vw,2.5rem)] font-semibold leading-[1.35] tracking-tight whitespace-pre-wrap [overflow-wrap:anywhere]";
	return (
		<form
			ref={boxRef}
			onSubmit={(e) => {
				e.preventDefault();
				onAdd();
			}}
			className="flex items-end gap-4 border-b-4 border-coal pb-3"
		>
			<div className={`relative min-w-0 flex-1 ${size}`}>
				{/* The visible text. It sets the height; the field lies exactly on top of it. */}
				<div aria-hidden="true" className="min-h-[1.35em]">
					{text ? (
						words.map((w, i) =>
							isShorthand(w) ? (
								<span key={i} className="rounded-[0.15em] bg-coal box-decoration-clone text-white shadow-[0_0_0_0.1em_var(--color-coal)]">
									{w}
								</span>
							) : (
								w
							),
						)
					) : (
						<span className="opacity-65">Type it here</span>
					)}
					{"\u200b"}
				</div>
				<textarea
					id="answer"
					rows={1}
					value={text}
					maxLength={120}
					onFocus={onTouch}
					onChange={(e) => setText(e.target.value.replace(/\n/g, " "))}
					onKeyDown={(e) => {
						if (e.key !== "Enter") return;
						e.preventDefault();
						onAdd();
					}}
					className="absolute inset-0 size-full resize-none overflow-hidden bg-transparent text-transparent caret-coal"
				/>
			</div>
			<button type="submit" aria-label="Add to the board" className="grid size-12 shrink-0 place-items-center rounded-lg bg-coal text-white hover:bg-black">
				<CornerDownLeft size={22} />
			</button>
		</form>
	);
}

function Card({ item, lifted }) {
	const person = PEOPLE.find((p) => p.id === item.assigned_to);
	return (
		<div data-demo={item.id} className={`relative rounded-lg bg-white p-3 text-[15px] ${lifted ? "shadow-pop" : "shadow-[0_1px_0_rgb(0_0_0/0.18)]"}`}>
			<div className="flex items-start gap-2">
				<p className={`min-w-0 flex-1 break-words font-medium leading-snug ${item.status === "done" ? "text-faint line-through" : ""}`}>{item.title}</p>
				{person && <Avatar name={person.name} size={24} />}
			</div>
			<div className="mt-2 flex h-5 items-center gap-2 text-xs text-faint">
				<TypeIcon type={item.type} size={14} /> {item.key}
				<PriorityIcon priority={item.priority} size={14} />
				{item.tags.slice(0, 1).map((t) => (
					<Tag key={t}>{t}</Tag>
				))}
				<span className="ml-auto">
					<Points value={item.story_points} />
				</span>
			</div>
		</div>
	);
}

/** Written from wherever the cards are right now, like the real one. */
function Standup({ issues }) {
	// What a visitor adds without naming anyone is theirs.
	const people = [{ id: null, name: "You" }, ...PEOPLE]
		.map((p) => ({ ...p, issues: issues.filter((i) => i.assigned_to === p.id) }))
		.filter((p) => p.issues.length);
	return (
		<div className="grid gap-3 sm:min-h-64 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
			{people.map((p) => (
				<section key={p.name} className="pop rounded-lg bg-white p-4 text-[15px]">
					<h3 className="mb-2 flex items-center gap-2 font-bold">
						<Avatar name={p.name} size={26} /> {p.name}
					</h3>
					{["done", "inprogress", "todo"].map((s) =>
						p.issues
							.filter((i) => i.status === s)
							.map((i) => (
								<p key={i.id} className="flex items-start gap-2 py-1 leading-snug">
									<span className="pt-0.5">
										<StatusIcon status={s} />
									</span>
									<span>
										<span className="text-faint">{{ done: "Did", inprogress: "Doing", todo: "Next:" }[s]}</span> {i.title}
									</span>
								</p>
							)),
					)}
				</section>
			))}
		</div>
	);
}

/**
 * The homepage is a working board. The parser, icons and drag and drop are the
 * app's own, and what a visitor makes here follows them into their account.
 */
export default function LandingDemo({ signedIn }) {
	const [issues, setIssues] = useState(() => [
		...readDraft().map(({ title, status, ...rest }, i) => issue(FIRST + i, status, title, { ...rest, mine: true })),
		...SAMPLES,
	]);
	const [next, setNext] = useState(() => FIRST + readDraft().length);
	const [text, setText] = useState("");
	const [standup, setStandup] = useState(false);
	const [commit, setCommit] = useState(null);
	const [guest, setGuest] = useState(null); // Sam's pointer
	const touched = useRef(false);
	const box = useRef(null);
	const board = useRef(null);
	const flight = useRef(null); // a card about to change place, and where it was
	const timers = useRef([]);

	const mine = issues.filter((i) => i.mine);
	const busy = Boolean(commit || guest);
	const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
	useEffect(() => () => timers.current.forEach(clearTimeout), []);

	// Saved as it changes, so every way of signing up keeps it.
	useEffect(() => saveDraft(issues.filter((i) => i.mine)), [issues]);

	// Glide a card from where it was to where it is now.
	useLayoutEffect(() => {
		const from = flight.current;
		flight.current = null;
		const el = from && cardAt(from.id);
		if (!el || calm()) return;
		const to = el.getBoundingClientRect();
		el.style.zIndex = 20;
		el.animate(
			[
				{ transform: `translate(${from.x - to.left}px, ${from.y - to.top}px) rotate(-3deg) scale(1.04)` },
				{ transform: "none" },
			],
			{ duration: 620, easing: "cubic-bezier(.2,.9,.25,1)" },
		).onfinish = () => {
			el.style.zIndex = "";
		};
	}, [issues]);

	const add = (line, own) => {
		const { title, fields } = parseQuickAdd(line, { members: PEOPLE });
		if (!title) return;
		const { left: x, top: y } = box.current.getBoundingClientRect();
		flight.current = { id: `demo-${next}`, x, y };
		setIssues([issue(next, "todo", title, { ...fields, mine: own }), ...issues]);
		setNext(next + 1);
		setText("");
		setStandup(false);
	};

	const shift = (id, status) => {
		const el = cardAt(id);
		if (el) {
			const { left: x, top: y } = el.getBoundingClientRect();
			flight.current = { id, x, y };
		}
		setIssues((all) => {
			const card = all.find((i) => i.id === id);
			return card ? [{ ...card, status }, ...all.filter((i) => i.id !== id)] : all;
		});
	};

	// Show how it works once, and get out of the way as soon as someone joins in.
	const latestAdd = useRef(add);
	useEffect(() => {
		latestAdd.current = add;
	});
	useEffect(() => {
		if (calm() || readDraft().length) return;
		let n = 0;
		const tick = setInterval(() => {
			if (touched.current) return clearInterval(tick);
			n += 1;
			if (n <= EXAMPLE.length) setText(EXAMPLE.slice(0, n));
			else if (n > EXAMPLE.length + 14) {
				clearInterval(tick);
				latestAdd.current(EXAMPLE, false);
			}
		}, 45);
		return () => clearInterval(tick);
	}, []);
	const onTouch = () => {
		if (touched.current) return;
		touched.current = true;
		if (EXAMPLE.startsWith(text)) setText("");
	};

	const pushCommit = () => {
		onTouch();
		const target = issues.find((i) => i.status !== "done");
		if (!target) return;
		setStandup(false);
		setCommit(target.key);
		later(() => shift(target.id, "done"), 900);
		later(() => setCommit(null), 3200);
	};

	const callSam = () => {
		onTouch();
		const target = issues.find((i) => i.status === "todo") || issues.find((i) => i.status === "inprogress");
		if (!target) return;
		setStandup(false);
		const status = target.status === "todo" ? "inprogress" : "done";
		// The wrapper is already in place while the card inside it is still gliding.
		const reach = () => {
			const card = cardAt(target.id)?.parentElement;
			if (!card || !board.current) return;
			const [a, b] = [card.getBoundingClientRect(), board.current.getBoundingClientRect()];
			setGuest({ x: a.left - b.left + 60, y: a.top - b.top + 24 });
		};
		const width = board.current.offsetWidth;
		setGuest({ x: width - 40, y: 320 });
		later(reach, 60);
		later(() => shift(target.id, status), 900);
		later(reach, 920);
		later(() => setGuest({ x: width - 40, y: 320 }), 2100);
		later(() => setGuest(null), 2800);
	};

	const onDragEnd = ({ draggableId, destination }) => {
		if (!destination) return;
		const moved = { ...issues.find((i) => i.id === draggableId), status: destination.droppableId };
		const rest = issues.filter((i) => i.id !== draggableId);
		const before = rest.filter((i) => i.status === moved.status)[destination.index];
		const at = before ? rest.indexOf(before) : rest.length;
		setIssues([...rest.slice(0, at), moved, ...rest.slice(at)]);
	};

	const trick = "inline-flex h-11 items-center gap-2 rounded-lg border-2 border-coal px-3.5 text-[15px] font-semibold hover:bg-coal hover:text-white disabled:opacity-50";
	const keep = mine.length > 0;

	return (
		<>
			<Answer text={text} setText={setText} onAdd={() => add(text, true)} onTouch={onTouch} boxRef={box} />
			<div className="mt-3 flex flex-wrap gap-2" aria-label="Shorthand you can add">
				{SHORTHAND.map((s) => (
					<button
						key={s}
						type="button"
						onClick={() => {
							const typed = touched.current ? text.trimEnd() : "";
							onTouch();
							if (!typed.split(/\s+/).includes(s)) setText(`${typed} ${s} `.trimStart());
							document.getElementById("answer").focus();
						}}
						className="h-9 rounded-md bg-coal/10 px-2.5 text-[15px] font-semibold hover:bg-coal hover:text-white"
					>
						{s}
					</button>
				))}
			</div>

			<div ref={board} className="relative mt-8">
				{standup ? (
					<Standup issues={issues} />
				) : (
					<DragDropContext onDragStart={onTouch} onDragEnd={onDragEnd}>
						<div className="grid gap-3 sm:grid-cols-3">
							{COLUMNS.map((c) => (
								<div key={c.id} className="rounded-xl bg-coal/12 p-2">
									<h2 className="px-1.5 pb-2 pt-0.5 text-[15px] font-bold">{c.label}</h2>
									<Droppable droppableId={c.id}>
										{(provided, { isDraggingOver }) => (
											<div ref={provided.innerRef} {...provided.droppableProps} className={`min-h-14 rounded-lg sm:min-h-52 ${isDraggingOver ? "bg-coal/10" : ""}`}>
												{issues
													.filter((i) => i.status === c.id)
													.map((i, index) => (
														<Draggable key={i.id} draggableId={i.id} index={index}>
															{(drag, { isDragging }) => (
																<div ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps} className="mb-2 rounded-lg">
																	<Card item={i} lifted={isDragging} />
																</div>
															)}
														</Draggable>
													))}
												{provided.placeholder}
											</div>
										)}
									</Droppable>
								</div>
							))}
						</div>
					</DragDropContext>
				)}
				{guest && (
					<span
						aria-hidden="true"
						className="pointer-events-none absolute left-0 top-0 z-30 flex items-start transition-transform duration-700 ease-out"
						style={{ transform: `translate(${guest.x}px, ${guest.y}px)` }}
					>
						<MousePointer2 size={24} className="fill-[#1d63d8] text-white" />
						<span className="mt-4 rounded-md bg-[#1d63d8] px-2 py-0.5 text-sm font-semibold text-white">Sam</span>
					</span>
				)}
			</div>

			<div className="mt-5 flex flex-wrap items-center gap-2.5">
				<button type="button" className={trick} onClick={callSam} disabled={busy}>
					<MousePointer2 size={17} /> Let Sam help
				</button>
				<button type="button" className={trick} onClick={pushCommit} disabled={busy}>
					<GitCommitHorizontal size={18} /> Push a commit
				</button>
				<button type="button" className={trick} aria-pressed={standup} onClick={() => setStandup(!standup)} disabled={busy}>
					<MessagesSquare size={17} /> {standup ? "Back to the board" : "Write the standup"}
				</button>
				<Link
					to={signedIn ? (keep ? "/keep" : "/my-issues") : "/signup"}
					state={{ keep: true }}
					className="inline-flex h-13 items-center gap-2 rounded-lg bg-coal px-5 text-lg font-bold text-white hover:bg-black max-sm:w-full max-sm:justify-center sm:ml-auto"
				>
					{keep ? `Keep your ${mine.length > 1 ? plural(mine.length, "issue") : "issue"}` : signedIn ? "Open Flux" : "Start your board"} <ArrowRight size={20} />
				</Link>
			</div>
			<p role="status" className="mt-3 min-h-9">
				{commit && <code className="pop inline-block rounded-md bg-coal px-3 py-1.5 font-mono text-sm text-white">git commit -m "fixes {commit}"</code>}
			</p>
		</>
	);
}
