import { useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { ChevronDown, Copy } from "lucide-react";
import { PageHeader } from "../ui/Page";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import Picker from "../ui/Picker";
import { Button, Failed, Loading } from "../ui/controls";
import IssueLine from "../issue/IssueLine";
import { useStandup } from "../lib/queries";

/** Midnight at the start of the last working day: on a Monday, that is Friday. */
const lastWorkday = () => {
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	do d.setDate(d.getDate() - 1);
	while (d.getDay() === 0 || d.getDay() === 6);
	return d.toISOString();
};
const daysAgo = (n) => {
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	d.setDate(d.getDate() - n);
	return d.toISOString();
};

const RANGES = [
	{ value: "workday", label: "Since the last working day", since: lastWorkday },
	{ value: "week", label: "Past 7 days", since: () => daysAgo(7) },
	{ value: "sprint", label: "Past 14 days", since: () => daysAgo(14) },
];

const PARTS = [
	["Done", "done"],
	["Now", "now"],
	["Next", "next"],
];

const blockedBy = (issue) => issue.blockers?.map((b) => `${b.task_key}${b.assignee_name ? ` (${b.assignee_name})` : ""}`).join(", ");

const asText = (people) =>
	people
		.map((p) =>
			[
				p.name,
				...PARTS.flatMap(([label, key]) =>
					p[key].map((i) => `  ${label}: ${i.task_key} ${i.title}${blockedBy(i) ? ` [blocked by ${blockedBy(i)}]` : ""}`),
				),
			].join("\n"),
		)
		.join("\n\n");

export default function StandupPage() {
	const { id } = useParams();
	const [range, setRange] = useState("workday");
	const { since, label } = RANGES.find((r) => r.value === range);
	const { data, error, refetch } = useStandup(id, since());
	const busy = data?.people.filter((p) => PARTS.some(([, key]) => p[key].length > 0)) || [];
	const quiet = data?.people.filter((p) => !busy.includes(p)) || [];

	return (
		<>
			<PageHeader title="Standup">
				<Picker
					align="end"
					value={range}
					onChange={setRange}
					options={RANGES}
					trigger={
						<Chip className="h-8!">
							{label} <ChevronDown size={13} className="text-faint" />
						</Chip>
					}
				/>
				<Button
					disabled={busy.length === 0}
					onClick={() =>
						navigator.clipboard.writeText(asText(busy)).then(
							() => toast("Copied, ready to paste into chat"),
							() => toast.error("Your browser blocked copying"),
						)
					}
				>
					<Copy size={14} /> <span className="max-sm:sr-only">Copy as text</span>
				</Button>
			</PageHeader>
			<div className="flex-1 overflow-y-auto px-4 pb-10 lg:px-6">
				<div className="max-w-4xl">
					<p className="mb-5 max-w-prose text-mid">Written from what moved on the board, so nobody has to remember or type it.</p>
					{error ? (
						<Failed error={error} retry={refetch} />
					) : !data ? (
						<Loading />
					) : (
						<>
							{busy.map((p) => (
								<section key={p.id} className="border-t border-line py-4">
									<h2 className="mb-2 flex items-center gap-2.5 text-base font-semibold">
										<Avatar name={p.name} src={p.avatar_url} size={26} /> {p.name}
									</h2>
									{PARTS.filter(([, key]) => p[key].length > 0).map(([part, key]) => (
										<div key={key} className="flex gap-2 sm:pl-9">
											<h3 className="w-12 shrink-0 pt-2 text-mid">{part}</h3>
											<div className="min-w-0 flex-1">
												{p[key].map((i) => (
													<div key={i.id}>
														<IssueLine issue={i} />
														{i.blockers?.length > 0 && (
															<p className="mb-1 pl-2 text-[13px] text-danger sm:pl-38">Waiting on {blockedBy(i)}</p>
														)}
													</div>
												))}
											</div>
										</div>
									))}
								</section>
							))}
							{quiet.length > 0 && (
								<p className="border-t border-line py-4 text-mid">
									Nothing on the board for {new Intl.ListFormat(undefined).format(quiet.map((p) => p.name))}.
									{busy.length === 0 && " Assign issues to people and what they finish, start and have next shows up here."}
								</p>
							)}
						</>
					)}
				</div>
			</div>
		</>
	);
}
