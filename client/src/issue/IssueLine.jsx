import { Ban } from "lucide-react";
import { PriorityIcon, StatusIcon } from "../ui/icons";
import { useOpenIssue } from "../lib/hooks";
import { statusLabel } from "../lib/issues";
import { DueDate } from "./bits";

/** One issue as a line that opens it: My issues, Standup and Reports use it. */
export default function IssueLine({ issue, children }) {
	const { open, issueKey } = useOpenIssue();
	return (
		<button
			type="button"
			onClick={() => open(issue)}
			className={`flex min-h-9 w-full items-center gap-2.5 rounded-md px-2 text-left hover:bg-hover pointer-coarse:min-h-11 ${
				issueKey === issue.task_key ? "bg-accent-soft" : ""
			}`}
		>
			{issue.priority && <PriorityIcon priority={issue.priority} />}
			<span title={statusLabel(issue.status)} className="grid shrink-0">
				<StatusIcon status={issue.status} />
			</span>
			<span className="w-20 shrink-0 whitespace-nowrap tabular-nums text-faint max-sm:hidden">{issue.task_key}</span>
			<span className="min-w-0 flex-1 truncate">{issue.title}</span>
			{issue.open_blockers > 0 && issue.status !== "done" && (
				<span className="flex shrink-0 items-center gap-1 text-xs font-medium text-danger">
					<Ban size={12} aria-hidden="true" /> Blocked
				</span>
			)}
			{children}
			<DueDate issue={issue} />
		</button>
	);
}
