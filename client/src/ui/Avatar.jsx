import { UserRound } from "lucide-react";

// Muted enough to sit in a list of fifty; white initials pass AA on all of them.
const COLORS = ["#8a3b5c", "#2f6275", "#6b5329", "#4c4f8c", "#3b6b4a", "#8c4a2b", "#5c4376", "#48617f"];

const colorFor = (name) => {
	let hash = 0;
	for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
	return COLORS[((hash ^ (hash >>> 5)) >>> 0) % COLORS.length];
};

const initials = (name) => {
	const words = name.trim().split(/\s+/);
	return (words.length > 1 ? words[0][0] + words.at(-1)[0] : name.slice(0, 2)).toUpperCase();
};

export default function Avatar({ name, src, size = 20, className = "" }) {
	const box = { width: size, height: size, fontSize: Math.max(9, size * 0.42) };
	if (!name) {
		return (
			<span
				title="Unassigned"
				className={`inline-grid shrink-0 place-items-center rounded-full border border-dashed border-line-strong text-faint ${className}`}
				style={box}
			>
				<UserRound size={size * 0.55} aria-hidden="true" />
			</span>
		);
	}
	if (src) {
		return (
			<img
				src={src}
				alt=""
				title={name}
				referrerPolicy="no-referrer"
				className={`shrink-0 rounded-full object-cover ${className}`}
				style={box}
			/>
		);
	}
	return (
		<span
			title={name}
			aria-hidden="true"
			className={`inline-grid shrink-0 place-items-center rounded-full font-semibold leading-none text-white ${className}`}
			style={{ ...box, background: colorFor(name) }}
		>
			{initials(name)}
		</span>
	);
}

export function AvatarStack({ people, max = 4, size = 22 }) {
	const extra = people.length - max;
	return (
		<span className="flex items-center">
			{people.slice(0, max).map((p, i) => (
				<Avatar key={p.id} name={p.name} src={p.avatar_url} size={size} className={`ring-2 ring-page ${i ? "-ml-1.5" : ""}`} />
			))}
			{extra > 0 && <span className="ml-1.5 text-xs text-faint">+{extra}</span>}
		</span>
	);
}
