import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { PageHeader } from "../ui/Page";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import Picker from "../ui/Picker";
import { StatusIcon } from "../ui/icons";
import { Empty, Failed, Loading } from "../ui/controls";
import IssueLine from "../issue/IssueLine";
import { BurndownChart, Figure, PairBars } from "../reports/charts";
import { COLORS } from "../reports/colors";
import { useBurndown, useReports, useSprints } from "../lib/queries";
import { formatDay, plural } from "../lib/dates";
import { statusLabel } from "../lib/issues";

const days = (n) => (n < 1 ? `${Math.max(1, Math.round(n * 24))} h` : plural(n, "day"));

/** Says where the sprint is heading, with the arithmetic it is based on. */
function Forecast({ forecast: f }) {
	const count = (n) => (n === 1 ? `1 ${f.unit.slice(0, -1)}` : `${n} ${f.unit}`);
	const pace = `You finish about ${count(f.pace)} a day and need ${count(f.needed)}.`;
	const { headline, detail, tone } = {
		early: { headline: `${f.sprint.name} has just started`, detail: "A forecast appears after its first full day." },
		empty: { headline: `${f.sprint.name} has no issues`, detail: "Add some from the backlog." },
		done: { headline: `${f.sprint.name} is finished`, detail: `All ${count(f.total)} are done.`, tone: "text-good" },
		overdue: {
			headline: `${f.sprint.name} is past its end date`,
			detail: `${count(f.remaining)} left. Complete it and choose where the rest goes.`,
			tone: "text-danger",
		},
		on_track: { headline: `${f.sprint.name} is on track`, detail: pace, tone: "text-good" },
		behind: {
			headline: `${f.sprint.name} is behind`,
			detail:
				f.daysLeft > 0
					? `${pace} At this pace about ${count(Math.max(1, Math.round(f.remaining - f.pace * f.daysLeft)))} won't fit, so move something out now.`
					: `It ends today with ${count(f.remaining)} left.`,
			tone: "text-danger",
		},
	}[f.state];
	return (
		<section className="mb-8">
			<h2 className={`text-xl font-semibold tracking-tight ${tone || ""}`}>{headline}</h2>
			<p className="mt-1 max-w-prose text-mid">{detail}</p>
		</section>
	);
}

function Numbers({ summary, flow }) {
	const items = [
		["In progress", summary.in_flight],
		["Finished in 30 days", summary.done_30d],
		["Overdue", summary.overdue],
		["Unassigned", summary.unassigned],
		["Typical time to finish", flow.cycleSample ? days(flow.cycleMedian) : "No data yet", flow.cycleSample ? `Half of ${flow.cycleSample} issues took less, from start to done` : "Counts from In progress to Done"],
	];
	return (
		<dl className="mb-10 flex flex-wrap gap-x-10 gap-y-4 border-y border-line py-4">
			{items.map(([label, value, note]) => (
				<div key={label} title={note}>
					<dt className="text-[13px] text-mid">{label}</dt>
					<dd className="mt-0.5 text-lg font-semibold">{value}</dd>
				</div>
			))}
		</dl>
	);
}

function Burndown({ projectId, sprints }) {
	const started = sprints.filter((s) => s.status !== "planned").sort((a, b) => new Date(b.started_at) - new Date(a.started_at));
	const [chosen, setChosen] = useState(null);
	const sprint = started.find((s) => s.id === chosen) || started.find((s) => s.status === "active") || started[0];
	const { data, error } = useBurndown(projectId, sprint?.id);

	if (!sprint) return <Empty title="No burndown yet">Start a sprint and its progress is drawn here day by day.</Empty>;
	const points = (data?.days || []).map((d) => ({ ...d, label: formatDay(d.date) }));
	return (
		<Figure
			title="Burndown"
			legend={[
				{ label: `${data?.unit === "issues" ? "Issues" : "Points"} left`, color: COLORS.A, line: true },
				{ label: "Even pace", color: COLORS.MUTED, line: true },
			]}
			columns={["Day", "Left", "Even pace"]}
			rows={points.map((p) => [p.label, p.remaining, p.ideal])}
			note={
				<Picker
					value={sprint.id}
					onChange={setChosen}
					options={started.map((s) => ({ value: s.id, label: s.name }))}
					trigger={
						<Chip>
							{sprint.name} <ChevronDown size={13} className="text-faint" />
						</Chip>
					}
				/>
			}
		>
			{error ? <Failed error={error} /> : points.length ? <BurndownChart points={points} unit={data.unit} /> : <div className="h-[210px]" />}
		</Figure>
	);
}

/** One row per item, a bar for the size and the number beside it. */
function Meter({ rows }) {
	const max = Math.max(1, ...rows.map((r) => r.value));
	return (
		<ul className="space-y-1">
			{rows.map((r) => (
				<li key={r.id} className="flex min-h-8 items-center gap-3">
					<span className="flex w-36 shrink-0 items-center gap-2 truncate">{r.label}</span>
					<span className="h-2.5 flex-1">
						<span className="block h-full min-w-px rounded-r" style={{ width: `${(r.value / max) * 100}%`, background: r.color || "var(--c-chart-b)" }} />
					</span>
					<span className="w-28 shrink-0 text-right tabular-nums text-mid">{r.text}</span>
				</li>
			))}
		</ul>
	);
}

export default function ReportsPage() {
	const { id } = useParams();
	const { data, error, refetch } = useReports(id);
	const { data: sprints = [] } = useSprints(id);

	const body = () => {
		if (error) return <Failed error={error} retry={refetch} />;
		if (!data) return <Loading rows={8} className="h-14" />;
		if (data.summary.open === 0 && data.flow.leadSample === 0) {
			return (
				<Empty title="Nothing to report yet">
					Reports are worked out from your issues. <Link to={`/p/${id}/board`} className="text-accent underline">Add the first ones</Link>.
				</Empty>
			);
		}
		const { velocity, throughput, byStatus, workload, stale } = data;
		const average = velocity.length ? Math.round(velocity.reduce((n, s) => n + s.completed_points, 0) / velocity.length) : 0;
		return (
			<>
				{data.forecast && <Forecast forecast={data.forecast} />}
				<Numbers summary={data.summary} flow={data.flow} />
				<div className="grid gap-x-12 gap-y-12 xl:grid-cols-2">
					<Burndown projectId={id} sprints={sprints} />
					{velocity.length > 0 && (
						<Figure
							title="Velocity"
							legend={[
								{ label: "Committed", color: COLORS.MUTED },
								{ label: "Completed", color: COLORS.A },
							]}
							columns={["Sprint", "Committed", "Completed"]}
							rows={velocity.map((s) => [s.name, s.committed_points, s.completed_points])}
							note={`${plural(average, "point")} a sprint on average. A good starting size for the next one.`}
						>
							<PairBars
								label="Points committed and completed in each sprint"
								groups={velocity.map((s) => ({ ...s, label: s.name.length > 12 ? `${s.name.slice(0, 11)}…` : s.name, tip: s.name }))}
								series={[
									{ key: "committed_points", label: "Committed", color: COLORS.MUTED },
									{ key: "completed_points", label: "Completed", color: COLORS.A },
								]}
							/>
						</Figure>
					)}
					<Figure
						title="Created and completed each week"
						legend={[
							{ label: "Created", color: COLORS.B },
							{ label: "Completed", color: COLORS.A },
						]}
						columns={["Week of", "Created", "Completed"]}
						rows={throughput.map((w) => [formatDay(w.week), w.created, w.completed])}
					>
						<PairBars
							label="Issues created and completed each week"
							groups={throughput.map((w) => ({ ...w, id: w.week, label: formatDay(w.week), tip: `Week of ${formatDay(w.week)}` }))}
							series={[
								{ key: "created", label: "Created", color: COLORS.B },
								{ key: "completed", label: "Completed", color: COLORS.A },
							]}
						/>
					</Figure>
					<section>
						<h2 className="mb-3 text-base font-semibold">Where open issues are</h2>
						<Meter
							rows={byStatus.map((s) => ({
								id: s.status,
								label: (
									<>
										<StatusIcon status={s.status} /> {statusLabel(s.status)}
									</>
								),
								value: s.count,
								color: `var(--c-${s.status})`,
								text: s.wip_limit ? (
									<span className={s.count > s.wip_limit ? "font-medium text-danger" : ""}>
										{s.count} of {s.wip_limit} allowed
									</span>
								) : (
									s.count
								),
							}))}
						/>
					</section>
					<section>
						<h2 className="mb-3 text-base font-semibold">Open work by person</h2>
						<Meter
							rows={workload.map((p) => ({
								id: p.id,
								label: (
									<>
										<Avatar name={p.name} src={p.avatar_url} size={20} /> <span className="truncate">{p.name}</span>
									</>
								),
								value: p.todo + p.in_flight,
								text: `${plural(p.todo + p.in_flight, "issue")}${p.points ? `, ${p.points} pt` : ""}`,
							}))}
						/>
					</section>
					{stale.length > 0 && (
						<section>
							<h2 className="mb-1 text-base font-semibold">Started, then untouched for 3 days or more</h2>
							{stale.map((i) => (
								<IssueLine key={i.id} issue={{ ...i, project_id: id }}>
									<span className="shrink-0 text-xs text-faint">{plural(Math.floor(i.idle_days), "day")}</span>
								</IssueLine>
							))}
						</section>
					)}
				</div>
			</>
		);
	};

	return (
		<>
			<PageHeader title="Reports" />
			<div className="flex-1 overflow-y-auto px-4 pb-14 pt-2 lg:px-6">
				<div className="max-w-6xl">{body()}</div>
			</div>
		</>
	);
}
