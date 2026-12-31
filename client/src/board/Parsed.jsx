import Avatar from "../ui/Avatar";
import { PriorityIcon, TypeIcon } from "../ui/icons";
import { PRIORITIES, TYPES } from "../lib/issues";
import { Tag } from "../issue/bits";

/** Shows what the shorthand in a title was read as. */
export function Parsed({ fields, members }) {
	if (Object.keys(fields).length === 0) return null;
	const person = members.find((m) => m.id === fields.assigned_to);
	return (
		<div aria-live="polite" className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-mid">
			{fields.type && (
				<span className="flex items-center gap-1">
					<TypeIcon type={fields.type} size={13} /> {TYPES.find((t) => t.id === fields.type).label}
				</span>
			)}
			{fields.priority && (
				<span className="flex items-center gap-1">
					<PriorityIcon priority={fields.priority} size={13} /> {PRIORITIES.find((p) => p.id === fields.priority).label}
				</span>
			)}
			{person && (
				<span className="flex items-center gap-1">
					<Avatar name={person.name} src={person.avatar_url} size={15} /> {person.name.split(" ")[0]}
				</span>
			)}
			{fields.story_points !== undefined && <span>{fields.story_points} pt</span>}
			{fields.tags?.map((t) => (
				<Tag key={t}>{t}</Tag>
			))}
		</div>
	);
}
