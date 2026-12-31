/* Status, priority and type each have their own shape, so none relies on colour. */

const ring = (color, children) => (
	<>
		<circle cx="8" cy="8" r="6" fill="none" stroke={color} strokeWidth="1.75" />
		{children}
	</>
);

const STATUS = {
	backlog: (
		<circle cx="8" cy="8" r="6" fill="none" stroke="var(--c-backlog)" strokeWidth="1.75" strokeDasharray="2.2 2.5" />
	),
	todo: ring("var(--c-todo)"),
	inprogress: ring("var(--c-inprogress)", <path d="M8 4.5a3.5 3.5 0 0 1 0 7z" fill="var(--c-inprogress)" />),
	inreview: ring("var(--c-inreview)", <path d="M8 4.5A3.5 3.5 0 1 1 4.5 8H8z" fill="var(--c-inreview)" />),
	done: (
		<>
			<circle cx="8" cy="8" r="6.9" fill="var(--c-done)" />
			<path d="m5 8.2 2.1 2.1L11 6.2" fill="none" stroke="var(--c-page)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
		</>
	),
};

export function StatusIcon({ status, size = 15 }) {
	return (
		<svg viewBox="0 0 16 16" width={size} height={size} className="shrink-0" aria-hidden="true">
			{STATUS[status]}
		</svg>
	);
}

const BARS = { high: 3, medium: 2, low: 1 };

export function PriorityIcon({ priority, size = 15 }) {
	return (
		<svg viewBox="0 0 16 16" width={size} height={size} className="shrink-0" aria-hidden="true">
			{priority === "urgent" ? (
				<>
					<rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="var(--c-danger)" />
					<path d="M8 4.5v4.2M8 11.1v.4" stroke="var(--c-page)" strokeWidth="1.8" strokeLinecap="round" />
				</>
			) : (
				[0, 1, 2].map((i) => (
					<rect
						key={i}
						x={2 + i * 4.5}
						y={10 - i * 3.5}
						width="3"
						height={4 + i * 3.5}
						rx="1"
						fill={i < BARS[priority] ? "var(--c-mid)" : "var(--c-line-strong)"}
					/>
				))
			)}
		</svg>
	);
}

export function TypeIcon({ type, size = 15 }) {
	return (
		<svg viewBox="0 0 16 16" width={size} height={size} className="shrink-0" aria-hidden="true" fill="none">
			{type === "bug" && (
				<>
					<circle cx="8" cy="8.5" r="4" fill="var(--c-danger)" />
					<path
						d="M8 4.5V3M4.3 6 2.5 4.8M11.7 6l1.8-1.2M4 8.7H2M14 8.7h-2M4.4 11l-1.7 1.4M11.6 11l1.7 1.4"
						stroke="var(--c-danger)"
						strokeWidth="1.4"
						strokeLinecap="round"
					/>
				</>
			)}
			{type === "story" && <path d="M4 2.5h8v11.2l-4-2.9-4 2.9z" fill="var(--c-done)" />}
			{type === "task" && (
				<>
					<rect x="2.6" y="2.6" width="10.8" height="10.8" rx="2.4" stroke="var(--c-inprogress)" strokeWidth="1.6" />
					<path d="m5.4 8.2 1.8 1.8 3.4-3.8" stroke="var(--c-inprogress)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
				</>
			)}
		</svg>
	);
}
