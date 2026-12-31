import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { PageHeader } from "../ui/Page";
import { AvatarStack } from "../ui/Avatar";
import { Button, Empty, Failed, Loading } from "../ui/controls";
import { useProjects } from "../lib/queries";
import { formatDay, timeAgo } from "../lib/dates";
import { useUiStore } from "../store/useUiStore";

export default function ProjectsPage() {
	const { data: projects, error, refetch } = useProjects();
	const setNewProject = useUiStore((s) => s.setNewProject);
	return (
		<>
			<PageHeader title="Projects">
				<Button onClick={() => setNewProject(true)}>
					<Plus size={15} /> New project
				</Button>
			</PageHeader>
			<div className="flex-1 overflow-auto px-4 pb-10 lg:px-6">
				{error ? (
					<Failed error={error} retry={refetch} />
				) : !projects ? (
					<Loading />
				) : projects.length === 0 ? (
					<Empty title="No projects yet">Create one, or open an invite link from a teammate.</Empty>
				) : (
					<table className="w-full text-left">
						<thead className="text-[13px] text-faint">
							<tr className="border-b border-line">
								<th className="py-2 pr-4 font-normal">Name</th>
								<th className="py-2 pr-4 font-normal max-md:hidden">Sprint</th>
								<th className="py-2 pr-4 text-right font-normal">Open</th>
								<th className="py-2 pr-4 text-right font-normal max-sm:hidden">Done</th>
								<th className="py-2 pr-4 font-normal max-md:hidden">People</th>
								<th className="py-2 font-normal max-lg:hidden">Last change</th>
							</tr>
						</thead>
						<tbody>
							{projects.map((p) => (
								<tr key={p.id} className="relative border-b border-line hover:bg-side">
									<td className="py-3 pr-4">
										{/* Stretched over the row, so the whole line is the link. */}
										<Link to={`/p/${p.id}/board`} className="font-semibold after:absolute after:inset-0">
											{p.name}
										</Link>
										<span className="ml-2 text-faint">{p.key}</span>
									</td>
									<td className="py-3 pr-4 text-mid max-md:hidden">
										{p.active_sprint
											? `${p.active_sprint.name}${p.active_sprint.end_date ? `, ends ${formatDay(p.active_sprint.end_date)}` : ""}`
											: "None running"}
									</td>
									<td className="py-3 pr-4 text-right tabular-nums">{p.open_issues}</td>
									<td className="py-3 pr-4 text-right tabular-nums max-sm:hidden">{p.done_issues}</td>
									<td className="py-3 pr-4 max-md:hidden">
										<AvatarStack people={p.members} />
									</td>
									<td className="py-3 text-mid max-lg:hidden">{p.last_activity ? timeAgo(p.last_activity) : "No issues yet"}</td>
								</tr>
							))}
						</tbody>
					</table>
				)}
			</div>
		</>
	);
}
