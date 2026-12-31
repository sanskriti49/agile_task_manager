import { CalendarDays } from "lucide-react";
import { formatDue, isOverdue } from "../lib/dates";

export function Tag({ children }) {
	return (
		<span className="inline-block max-w-32 truncate rounded border border-line px-1.5 text-xs leading-[18px] text-mid">
			{children}
		</span>
	);
}

export function DueDate({ issue }) {
	if (!issue.due_date) return null;
	const late = isOverdue(issue);
	return (
		<span className={`inline-flex items-center gap-1 text-xs ${late ? "font-medium text-danger" : "text-faint"}`}>
			<CalendarDays size={12} aria-hidden="true" />
			<span className="sr-only">{late ? "Overdue since" : "Due"}</span>
			{formatDue(issue.due_date)}
		</span>
	);
}

export function Points({ value }) {
	if (!value) return null;
	return (
		<span
			title={`${value} story points`}
			className="inline-grid h-[18px] min-w-[18px] place-items-center rounded bg-sunk px-1 text-xs tabular-nums text-mid"
		>
			{value}
		</span>
	);
}

/** Text as typed, with links and `code` picked out. */
export function RichText({ children }) {
	return children.split(/(https?:\/\/[^\s<>()]+|`[^`\n]+`)/g).map((part, i) => {
		if (/^https?:\/\//.test(part)) {
			return (
				<a
					key={i}
					href={part}
					target="_blank"
					rel="noreferrer noopener"
					onClick={(e) => e.stopPropagation()}
					className="break-all text-accent underline underline-offset-2"
				>
					{part}
				</a>
			);
		}
		if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
			return (
				<code key={i} className="rounded bg-sunk px-1 py-0.5 font-mono text-[0.9em]">
					{part.slice(1, -1)}
				</code>
			);
		}
		return part;
	});
}
