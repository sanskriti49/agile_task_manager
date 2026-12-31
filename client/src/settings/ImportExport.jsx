import { useRef, useState } from "react";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { api, download } from "../lib/api";
import { keys, useAction } from "../lib/queries";
import { readIssues } from "../lib/csv";
import { plural } from "../lib/dates";
import { statusLabel } from "../lib/issues";
import { PriorityIcon, StatusIcon, TypeIcon } from "../ui/icons";
import { Button, Dialog } from "../ui/controls";

const BATCH = 1000;

function Preview({ project, file, onClose }) {
	const { issues, badDates } = file;
	const [sent, setSent] = useState(0);
	const run = useAction(
		async () => {
			const unmatched = new Set();
			for (let i = sent; i < issues.length; i += BATCH) {
				const result = await api.post(`/projects/${project.id}/issues/import`, { issues: issues.slice(i, i + BATCH) });
				result.unmatched.forEach((name) => unmatched.add(name));
				// A retry after a dropped connection carries on from here.
				setSent(Math.min(issues.length, i + BATCH));
			}
			return [...unmatched];
		},
		{
			invalidate: [keys.issues(project.id), keys.reports(project.id), keys.projects],
			success: `${plural(issues.length, "issue")} imported`,
			onSuccess: (unmatched) => {
				onClose();
				if (unmatched.length) {
					toast(`Left unassigned, because they aren't in this project: ${unmatched.slice(0, 5).join(", ")}${unmatched.length > 5 ? ` and ${unmatched.length - 5} more` : ""}`, { duration: 12000 });
				}
			},
		},
	);
	const hasPeople = issues.some((i) => i.assignee);

	return (
		<Dialog
			open
			onClose={onClose}
			width="max-w-2xl"
			title={`Import ${plural(issues.length, "issue")}`}
			description={`From ${file.name}. Check that the first few look right.`}
		>
			<div className="max-h-72 overflow-y-auto rounded-lg border border-line">
				{issues.slice(0, 20).map((i, n) => (
					<div key={n} className="flex h-9 items-center gap-2.5 border-b border-line px-3 last:border-b-0">
						<PriorityIcon priority={i.priority} />
						<TypeIcon type={i.type} />
						<span className="min-w-0 flex-1 truncate">{i.title}</span>
						<span className="flex shrink-0 items-center gap-1.5 text-[13px] text-mid">
							<StatusIcon status={i.status} /> {statusLabel(i.status)}
						</span>
					</div>
				))}
			</div>
			<ul className="mt-3 list-disc space-y-1 pl-5 text-mid">
				<li>They get new {project.key} numbers and land outside any sprint.</li>
				{hasPeople && <li>Assignees are matched by name or email. Issues for anyone not in this project come in unassigned.</li>}
				{badDates > 0 && <li>{plural(badDates, "due date")} couldn't be read for certain and will be left empty.</li>}
			</ul>
			<div className="mt-5 flex justify-end gap-2">
				<Button onClick={onClose}>Cancel</Button>
				<Button variant="primary" onClick={() => run.mutate()} disabled={run.isPending}>
					{run.isPending ? "Importing" : "Import"}
				</Button>
			</div>
		</Dialog>
	);
}

export default function ImportExport({ project, editable }) {
	const input = useRef(null);
	const [file, setFile] = useState(null);

	const choose = async (e) => {
		const [chosen] = e.target.files;
		e.target.value = "";
		if (!chosen) return;
		try {
			const result = readIssues(await chosen.text());
			if (result.issues.length === 0) throw new Error("There are no issues in that file");
			setFile({ name: chosen.name, ...result });
		} catch (err) {
			toast.error(err.message);
		}
	};

	return (
		<>
			<div className="flex flex-wrap gap-2">
				{editable && (
					<Button onClick={() => input.current.click()}>
						<Upload size={14} /> Import CSV
					</Button>
				)}
				<Button
					onClick={() => download(`/projects/${project.id}/issues/export`, `${project.key.toLowerCase()}-issues.csv`).catch((err) => toast.error(err.message))}
				>
					<Download size={14} /> Export CSV
				</Button>
			</div>
			<input ref={input} type="file" accept=".csv,text/csv" hidden onChange={choose} aria-label="CSV file" />
			{file && <Preview project={project} file={file} onClose={() => setFile(null)} />}
		</>
	);
}
