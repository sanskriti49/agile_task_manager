import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { keys, useAction, useSprints } from "../lib/queries";
import { addDays, plural, today } from "../lib/dates";
import { sumPoints } from "../lib/issues";
import { Button, Dialog, Field } from "../ui/controls";

const useSprintAction = (projectId, send, options = {}) =>
	useAction(send, {
		invalidate: [keys.sprints(projectId), keys.issues(projectId), keys.reports(projectId), keys.projects, keys.activity(projectId)],
		...options,
	});

/** Create, edit or start a sprint: the same four fields each time. */
export function SprintForm({ projectId, sprint, mode, issues = [], onClose }) {
	const navigate = useNavigate();
	const starting = mode === "start";
	const start = sprint?.start_date || (starting ? today() : "");
	const [form, setForm] = useState({
		name: sprint?.name || "",
		goal: sprint?.goal || "",
		start_date: start,
		end_date: sprint?.end_date || (starting ? addDays(start, 14) : ""),
	});
	const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), className: "field" });
	const base = `/projects/${projectId}/sprints`;
	const save = useSprintAction(
		projectId,
		(body) =>
			mode === "create"
				? api.post(base, body)
				: api.patch(`${base}/${sprint.id}${starting ? "/start" : ""}`, body),
		{
			success: starting ? `${form.name} started` : undefined,
			onSuccess: () => {
				onClose();
				if (starting) navigate(`/p/${projectId}/board`);
			},
		},
	);
	const badDates = form.start_date && form.end_date && form.end_date < form.start_date;
	const unestimated = issues.filter((i) => !i.story_points).length;

	return (
		<Dialog
			open
			onClose={onClose}
			title={{ create: "New sprint", edit: `Edit ${sprint?.name}`, start: `Start ${sprint?.name}` }[mode]}
			description={
				starting &&
				`${plural(issues.length, "issue")}, ${plural(sumPoints(issues), "point")}${unestimated ? `. ${unestimated} without an estimate` : ""}`
			}
		>
			<form
				className="space-y-4"
				onSubmit={(e) => {
					e.preventDefault();
					save.mutate({ ...form, start_date: form.start_date || null, end_date: form.end_date || null });
				}}
			>
				<Field label="Name">
					<input {...field("name")} required={mode !== "create"} maxLength={100} placeholder={mode === "create" ? "Numbered for you if left empty" : ""} />
				</Field>
				<Field label="Goal">
					<textarea {...field("goal")} rows={2} maxLength={2000} placeholder="What should be true when it ends?" />
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field label="Starts">
						<input type="date" {...field("start_date")} required={starting} />
					</Field>
					<Field label="Ends" error={badDates && "Must be after the start"}>
						<input type="date" {...field("end_date")} required={starting} min={form.start_date || undefined} />
					</Field>
				</div>
				<div className="flex justify-end gap-2">
					<Button onClick={onClose}>Cancel</Button>
					<Button type="submit" variant="primary" disabled={Boolean(badDates) || save.isPending}>
						{{ create: "Create sprint", edit: "Save", start: "Start sprint" }[mode]}
					</Button>
				</div>
			</form>
		</Dialog>
	);
}

/** Nothing left unfinished is lost: you choose where it goes, and see how much there is. */
export function CompleteSprint({ projectId, sprint, issues, onClose }) {
	const { data: sprints = [] } = useSprints(projectId);
	const done = issues.filter((i) => i.status === "done");
	const left = issues.filter((i) => i.status !== "done");
	const upcoming = sprints.filter((s) => s.status === "planned");
	const [target, setTarget] = useState(upcoming[0]?.id || "new");

	const complete = useSprintAction(
		projectId,
		async () => {
			let moveTo = target === "backlog" ? null : target;
			if (left.length === 0) moveTo = null;
			else if (target === "new") moveTo = (await api.post(`/projects/${projectId}/sprints`)).id;
			return api.patch(`/projects/${projectId}/sprints/${sprint.id}/complete`, { moveTo });
		},
		{ success: `${sprint.name} completed`, onSuccess: onClose },
	);
	const options = [
		...upcoming.map((s) => [s.id, s.name]),
		["new", "A new sprint"],
		["backlog", "The backlog"],
	];

	return (
		<Dialog
			open
			onClose={onClose}
			title={`Complete ${sprint.name}`}
			description={`${plural(done.length, "issue")} done (${plural(sumPoints(done), "point")}). ${
				left.length ? `${plural(left.length, "issue")} not finished (${plural(sumPoints(left), "point")}).` : "Everything was finished."
			}`}
		>
			{left.length > 0 && (
				<fieldset className="mb-5">
					<legend className="mb-1.5 font-medium">Move unfinished work to</legend>
					{options.map(([id, label]) => (
						<label key={id} className="flex min-h-8 items-center gap-2">
							<input type="radio" name="target" checked={target === id} onChange={() => setTarget(id)} className="accent-(--c-accent)" />
							{label}
						</label>
					))}
				</fieldset>
			)}
			<div className="flex justify-end gap-2">
				<Button onClick={onClose}>Cancel</Button>
				<Button variant="primary" onClick={() => complete.mutate()} disabled={complete.isPending}>
					Complete sprint
				</Button>
			</div>
		</Dialog>
	);
}
