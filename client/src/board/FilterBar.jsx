import { useRef } from "react";
import { ListFilter, Search, X } from "lucide-react";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import Picker from "../ui/Picker";
import { PriorityIcon, TypeIcon } from "../ui/icons";
import { Button } from "../ui/controls";
import { PRIORITIES, TYPES } from "../lib/issues";
import { useHotkeys } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";

export default function FilterBar({ filters, members = [], issues = [], children }) {
	const me = useAuthStore((s) => s.user?.id);
	const input = useRef(null);
	useHotkeys({ "/": () => input.current?.focus() });

	const labels = [...new Set(issues.flatMap((i) => i.tags))].sort();
	const options = [
		{ value: "flag:blocked", label: "Blocked" },
		{ value: "flag:overdue", label: "Overdue" },
		{ value: "flag:unestimated", label: "No estimate" },
		...PRIORITIES.map((p) => ({ value: `priority:${p.id}`, label: `${p.label} priority`, icon: <PriorityIcon priority={p.id} /> })),
		...TYPES.map((t) => ({ value: `type:${t.id}`, label: t.label, icon: <TypeIcon type={t.id} /> })),
		// A comma separates values in the URL.
		...labels.filter((l) => !l.includes(",")).map((l) => ({ value: `label:${l}`, label: l, hint: "Label" })),
	];
	const toggle = (id) => filters.set({ who: filters.who.includes(id) ? filters.who.filter((w) => w !== id) : [...filters.who, id] });
	// Yourself first, then whoever has work here.
	const people = [...members].filter((m) => m.role !== "viewer").sort((a, b) => (b.id === me) - (a.id === me));

	return (
		<div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-3 lg:px-6">
			<div className="relative w-40 max-sm:flex-1">
				<Search size={14} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
				<input
					ref={input}
					value={filters.q}
					onChange={(e) => filters.set({ q: e.target.value })}
					onKeyDown={(e) => {
						if (e.key !== "Escape") return;
						e.stopPropagation();
						filters.set({ q: "" });
						e.currentTarget.blur();
					}}
					placeholder="Filter"
					aria-label="Filter issues"
					className="field h-8 pl-8! py-1!"
				/>
			</div>
			<div role="group" aria-label="Filter by assignee" className="flex items-center gap-1">
				{people.slice(0, 7).map((m) => {
					const on = filters.who.includes(m.id);
					return (
						<button
							key={m.id}
							type="button"
							aria-pressed={on}
							aria-label={m.id === me ? "Only my issues" : `Only ${m.name}`}
							onClick={() => toggle(m.id)}
							className={`rounded-full ring-2 ${on ? "ring-accent" : "ring-transparent hover:ring-line-strong"}`}
						>
							<Avatar name={m.name} src={m.avatar_url} size={26} />
						</button>
					);
				})}
				<button
					type="button"
					aria-pressed={filters.who.includes("none")}
					aria-label="Only unassigned"
					onClick={() => toggle("none")}
					className={`rounded-full ring-2 ${filters.who.includes("none") ? "ring-accent" : "ring-transparent hover:ring-line-strong"}`}
				>
					<Avatar size={26} />
				</button>
			</div>
			<Picker
				multi
				search
				options={options}
				value={filters.is}
				onChange={(is) => filters.set({ is })}
				placeholder="Filter by"
				trigger={
					<Chip className={`h-8! ${filters.is.length ? "border-accent! text-accent" : ""}`}>
						<ListFilter size={14} />
						{filters.is.length ? `${filters.is.length} selected` : "Filter by"}
					</Chip>
				}
			/>
			{filters.active && (
				<Button size="sm" variant="ghost" onClick={filters.clear}>
					<X size={14} /> Clear
				</Button>
			)}
			<div className="ml-auto flex items-center gap-2">{children}</div>
		</div>
	);
}
