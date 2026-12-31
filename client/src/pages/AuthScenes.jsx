import Avatar from "../ui/Avatar";
import { PriorityIcon, TypeIcon } from "../ui/icons";
import { STATUSES } from "../lib/issues";

const SAMPLE = [{ title: "Your first task", type: "task", priority: "medium" }];
const TILT = ["-rotate-2", "rotate-1 lg:ml-10", "-rotate-1 lg:ml-4"];

/** The tasks made on the homepage. They become yours, face and all, as you type your name. */
export function Pile({ issues, name }) {
	const cards = (issues.length ? issues : SAMPLE).slice(0, 3);
	const person = name.trim();
	return (
		<div className="max-w-md space-y-3">
			{cards.map((card, i) => (
				<div
					key={i}
					className={`flex items-center gap-3 rounded-xl bg-white p-4 text-lg font-semibold shadow-[0_10px_24px_-14px_rgb(0_0_0/0.55)] ${TILT[i]} ${i ? "max-lg:hidden" : ""}`}
				>
					<TypeIcon type={card.type} size={18} />
					<span className="min-w-0 flex-1 truncate">{card.title}</span>
					<PriorityIcon priority={card.priority} size={18} />
					{/* A task given to one of the homepage's made-up people arrives unassigned. */}
					<span key={person ? "you" : "nobody"} className="pop flex">
						<Avatar name={card.assigned_to ? "" : person} size={36} />
					</span>
				</div>
			))}
		</div>
	);
}

const LANES = STATUSES.filter((s) => ["todo", "inprogress", "done"].includes(s.id));
// Where each of the three cards is after no, one and two fields are filled in.
const STEPS = [
	[0, 0, 1],
	[1, 0, 2],
	[2, 1, 2],
];
const WIDTHS = ["w-4/5", "w-3/5", "w-2/3"];

/** A board that picks up again as you fill in the form. */
export function Resume({ step }) {
	return (
		<div className="relative max-w-xl max-lg:hidden">
			<div className="grid grid-cols-3 gap-3">
				{LANES.map((lane) => (
					<div key={lane.id} className="h-64 rounded-xl bg-coal/12 px-3.5 py-2.5 font-bold">
						{lane.label}
					</div>
				))}
			</div>
			{STEPS[step].map((lane, i) => (
				<div
					key={i}
					className="absolute left-0 w-1/3 px-2.5 transition-transform duration-500 ease-out"
					style={{ top: 44 + i * 68, transform: `translateX(${lane * 100}%)` }}
				>
					<div className="space-y-2 rounded-lg bg-white p-3.5">
						<div className={`h-2.5 rounded-full ${WIDTHS[i]} ${lane === 2 ? "bg-(--c-done)" : "bg-coal"}`} />
						<div className="h-2 w-1/3 rounded-full bg-coal/20" />
					</div>
				</div>
			))}
		</div>
	);
}
