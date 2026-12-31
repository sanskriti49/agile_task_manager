import Picker from "../ui/Picker";
import Avatar from "../ui/Avatar";
import { PriorityIcon, StatusIcon, TypeIcon } from "../ui/icons";
import { POINTS, PRIORITIES, STATUSES, TYPES } from "../lib/issues";
import { useAuthStore } from "../store/useAuthStore";

const statusOptions = STATUSES.map((s) => ({ value: s.id, label: s.label, icon: <StatusIcon status={s.id} /> }));
const priorityOptions = PRIORITIES.map((p) => ({
	value: p.id,
	label: p.label,
	icon: <PriorityIcon priority={p.id} />,
}));
const typeOptions = TYPES.map((t) => ({ value: t.id, label: t.label, icon: <TypeIcon type={t.id} /> }));

export const StatusPicker = (props) => <Picker options={statusOptions} placeholder="Change status" {...props} />;
export const PriorityPicker = (props) => <Picker options={priorityOptions} placeholder="Set priority" {...props} />;
export const TypePicker = (props) => <Picker options={typeOptions} placeholder="Change type" {...props} />;

export function AssigneePicker({ members = [], ...props }) {
	const me = useAuthStore((s) => s.user?.id);
	// Yourself first: it is the most common choice by far.
	const people = [...members].sort((a, b) => (b.id === me) - (a.id === me));
	const options = [
		...people.map((m) => ({
			value: m.id,
			label: m.id === me ? `${m.name} (you)` : m.name,
			icon: <Avatar name={m.name} src={m.avatar_url} size={18} />,
		})),
		{ value: null, label: "Unassigned", icon: <Avatar size={18} /> },
	];
	return <Picker options={options} placeholder="Assign to" search {...props} />;
}

export function SprintPicker({ sprints = [], ...props }) {
	const options = [
		...sprints
			.filter((s) => s.status !== "completed")
			.map((s) => ({ value: s.id, label: s.name, hint: s.status === "active" ? "Active" : undefined })),
		{ value: null, label: "Backlog", hint: "No sprint" },
	];
	return <Picker options={options} placeholder="Move to sprint" {...props} />;
}

export function PointsPicker(props) {
	const options = POINTS.map((n) => ({ value: n, label: n === 0 ? "No estimate" : String(n) }));
	return (
		<Picker
			options={options}
			placeholder="Points"
			create={(text) => (/^\d{1,3}$/.test(text) ? Number(text) : undefined)}
			{...props}
		/>
	);
}

export function LabelPicker({ issues = [], value, ...props }) {
	const all = [...new Set([...issues.flatMap((i) => i.tags), ...value])].sort();
	return (
		<Picker
			multi
			value={value}
			options={all.map((t) => ({ value: t, label: t }))}
			placeholder="Add a label"
			create={(text) => text.replace(/^#/, "").slice(0, 40)}
			{...props}
		/>
	);
}
