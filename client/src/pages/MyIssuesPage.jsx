import { Link } from "react-router-dom";
import { PageHeader } from "../ui/Page";
import { Button, Empty, Failed, Loading } from "../ui/controls";
import IssueLine from "../issue/IssueLine";
import { useMyWork, useProjects } from "../lib/queries";
import { isOverdue, today } from "../lib/dates";
import { useUiStore } from "../store/useUiStore";

/** Each issue lands in the first group that fits, so the list reads top to bottom. */
const GROUPS = [
	["Overdue", isOverdue],
	["Due today", (i) => i.status !== "done" && i.due_date === today()],
	["In progress", (i) => i.status === "inprogress" || i.status === "inreview"],
	["Next in the sprint", (i) => i.status === "todo" && i.sprint_status === "active"],
	["Later", (i) => i.status !== "done"],
	["Finished this week", () => true],
];

export default function MyIssuesPage() {
	const { data: issues, error, refetch } = useMyWork();
	const { data: projects } = useProjects();
	const { openCreate, setNewProject } = useUiStore();

	const left = new Set(issues);
	const groups = GROUPS.map(([title, fits]) => {
		const items = [...left].filter(fits);
		items.forEach((i) => left.delete(i));
		return { title, items };
	}).filter((g) => g.items.length > 0);

	return (
		<>
			<PageHeader title="My issues" />
			<div className="flex-1 overflow-y-auto px-4 pb-10 lg:px-6">
				<div className="max-w-4xl">
					{error ? (
						<Failed error={error} retry={refetch} />
					) : !issues ? (
						<Loading />
					) : projects?.length === 0 ? (
						<Empty
							title="Start with a project"
							action={
								<Button variant="primary" onClick={() => setNewProject(true)}>
									New project
								</Button>
							}
						>
							A project holds your team's board, backlog and sprints. If a teammate has one already, ask them for an invite link.
						</Empty>
					) : issues.length === 0 ? (
						<Empty title="Nothing is assigned to you" action={<Button onClick={() => openCreate()}>New issue</Button>}>
							Pick something up from a <Link to="/projects" className="text-accent underline">project board</Link>.
						</Empty>
					) : (
						groups.map(({ title, items }) => (
							<section key={title} className="mb-6">
								<h2 className="mb-1 flex h-8 items-center gap-2 px-2 font-semibold">
									<span className={title === "Overdue" ? "text-danger" : ""}>{title}</span>
									<span className="font-normal tabular-nums text-faint">{items.length}</span>
								</h2>
								{items.map((i) => (
									<IssueLine key={i.id} issue={i}>
										<span className="max-w-40 shrink-0 truncate text-xs text-faint max-md:hidden">{i.project_name}</span>
									</IssueLine>
								))}
							</section>
						))
					)}
				</div>
			</div>
		</>
	);
}
