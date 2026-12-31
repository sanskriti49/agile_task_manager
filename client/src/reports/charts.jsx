import { useCallback, useState } from "react";
import { Button } from "../ui/controls";
import { COLORS } from "./colors";

const HEIGHT = 210;
const PAD = { top: 12, right: 12, bottom: 26, left: 34 };

/** Draw at the real width rather than scaling, so text and lines stay crisp. */
const useWidth = () => {
	const [width, setWidth] = useState(0);
	const ref = useCallback((el) => {
		if (!el) return;
		const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	return [ref, width];
};

/** Round upper bound and evenly spaced whole-number ticks. */
const scale = (max) => {
	const raw = Math.max(max, 1) / 4;
	const unit = 10 ** Math.floor(Math.log10(raw));
	const step = Math.max(1, [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= raw));
	const top = Math.ceil(Math.max(max, 1) / step) * step;
	return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
};

/** Title, legend and a switch to the same numbers as a table. */
export function Figure({ title, note, legend = [], columns, rows, children }) {
	const [table, setTable] = useState(false);
	return (
		<figure className="min-w-0">
			<figcaption className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
				<h2 className="text-base font-semibold">{title}</h2>
				{legend.map(({ label, color, line }) => (
					<span key={label} className="flex items-center gap-1.5 text-[13px] text-mid">
						<span className={line ? "h-0.5 w-3.5" : "size-2.5 rounded-[2px]"} style={{ background: color }} aria-hidden="true" />
						{label}
					</span>
				))}
				<Button size="sm" variant="ghost" className="ml-auto" aria-pressed={table} onClick={() => setTable(!table)}>
					{table ? "Show chart" : "Show table"}
				</Button>
			</figcaption>
			{table ? (
				<div className="max-h-[210px] overflow-y-auto">
					<table className="w-full tabular-nums">
						<thead>
							<tr className="border-b border-line text-left text-[13px] text-faint">
								{columns.map((c, i) => (
									<th key={c} className={`py-1 font-normal ${i ? "text-right" : ""}`}>
										{c}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{rows.map((row) => (
								<tr key={row[0]} className="border-b border-line">
									{row.map((cell, i) => (
										<td key={columns[i]} className={`py-1 ${i ? "text-right" : ""}`}>
											{cell ?? ""}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : (
				children
			)}
			{note && <p className="mt-2 text-[13px] text-mid">{note}</p>}
		</figure>
	);
}

function Tip({ x, width, title, items }) {
	const right = x > width / 2;
	return (
		<div
			role="status"
			className="pointer-events-none absolute top-2 z-10 rounded-md bg-raised px-2.5 py-1.5 text-[13px] shadow-pop"
			style={right ? { right: width - x + 10 } : { left: x + 10 }}
		>
			<p className="text-faint">{title}</p>
			{items.map(({ label, value, color }) => (
				<p key={label} className="flex items-center gap-2 whitespace-nowrap">
					<span className="h-0.5 w-3" style={{ background: color }} aria-hidden="true" />
					<span className="font-semibold tabular-nums">{value}</span>
					<span className="text-mid">{label}</span>
				</p>
			))}
		</div>
	);
}

function Grid({ ticks, y, width }) {
	return ticks.map((t) => (
		<g key={t}>
			<line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--c-line)" />
			<text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--c-faint)">
				{t}
			</text>
		</g>
	));
}

/** `points`: [{ label, ideal, remaining|null }] */
export function BurndownChart({ points, unit }) {
	const [ref, width] = useWidth();
	const [at, setAt] = useState(null);
	const { top, ticks } = scale(Math.max(...points.flatMap((p) => [p.ideal, p.remaining || 0])));
	const inner = Math.max(0, width - PAD.left - PAD.right);
	const x = (i) => PAD.left + (points.length > 1 ? (i / (points.length - 1)) * inner : 0);
	const y = (v) => PAD.top + (1 - v / top) * (HEIGHT - PAD.top - PAD.bottom);
	const path = (key) =>
		points
			.map((p, i) => [p[key], i])
			.filter(([v]) => v !== null)
			.map(([v, i], n) => `${n ? "L" : "M"}${x(i)},${y(v)}`)
			.join("");
	const real = points.filter((p) => p.remaining !== null);
	const every = Math.ceil(points.length / Math.max(2, Math.floor(inner / 64)));
	const hover = at === null ? null : points[at];

	const onMove = (e) => {
		const left = e.currentTarget.getBoundingClientRect().left;
		const i = Math.round(((e.clientX - left - PAD.left) / inner) * (points.length - 1));
		setAt(Math.min(points.length - 1, Math.max(0, i)));
	};
	const onKeyDown = (e) => {
		const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
		if (!by) return;
		e.preventDefault();
		setAt((prev) => Math.min(points.length - 1, Math.max(0, (prev ?? -1) + by)));
	};

	return (
		<div
			ref={ref}
			className="relative"
			style={{ height: HEIGHT }}
			tabIndex={0}
			role="img"
			aria-label={`Burndown. ${real.at(-1)?.remaining ?? 0} ${unit} left. Use the arrow keys to read each day.`}
			onPointerMove={onMove}
			onPointerLeave={() => setAt(null)}
			onBlur={() => setAt(null)}
			onKeyDown={onKeyDown}
		>
			{width > 0 && (
				<svg width={width} height={HEIGHT} aria-hidden="true">
					<Grid ticks={ticks} y={y} width={width} />
					{points.map(
						(p, i) =>
							i % every === 0 && (
								<text key={p.label} x={x(i)} y={HEIGHT - 6} textAnchor={i === 0 ? "start" : "middle"} fontSize="12" fill="var(--c-faint)">
									{p.label}
								</text>
							),
					)}
					{hover && <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--c-line-strong)" />}
					<path d={path("ideal")} fill="none" stroke={COLORS.MUTED} strokeWidth="2" />
					<path d={path("remaining")} fill="none" stroke={COLORS.A} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
					{(hover ? hover.remaining !== null : real.length > 0) && (
						<circle
							cx={x(hover ? at : real.length - 1)}
							cy={y(hover ? hover.remaining : real.at(-1).remaining)}
							r="4.5"
							fill={COLORS.A}
							stroke="var(--c-page)"
							strokeWidth="2"
						/>
					)}
				</svg>
			)}
			{hover && (
				<Tip
					x={x(at)}
					width={width}
					title={hover.label}
					items={[
						...(hover.remaining === null ? [] : [{ label: `${unit} left`, value: hover.remaining, color: COLORS.A }]),
						{ label: "even pace", value: hover.ideal, color: COLORS.MUTED },
					]}
				/>
			)}
		</div>
	);
}

const bar = (x, y, w, h) => {
	if (h <= 0) return "";
	const r = Math.min(4, h, w / 2);
	return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

/** Two bars per group. `series`: [{ key, label, color }]; `groups`: [{ id, label, tip, [key]: number }] */
export function PairBars({ groups, series, label }) {
	const [ref, width] = useWidth();
	const [at, setAt] = useState(null);
	const { top, ticks } = scale(Math.max(...groups.flatMap((g) => series.map((s) => g[s.key] || 0))));
	const inner = Math.max(0, width - PAD.left - PAD.right);
	const slot = inner / groups.length;
	const w = Math.min(22, Math.max(4, slot / 2 - 8));
	const y = (v) => PAD.top + (1 - v / top) * (HEIGHT - PAD.top - PAD.bottom);
	const middle = (i) => PAD.left + slot * (i + 0.5);
	const every = Math.ceil(52 / Math.max(slot, 1));

	return (
		<div ref={ref} className="relative" style={{ height: HEIGHT }} onPointerLeave={() => setAt(null)}>
			{width > 0 && (
				<svg width={width} height={HEIGHT} role="group" aria-label={label}>
					<Grid ticks={ticks} y={y} width={width} />
					{groups.map((g, i) => (
						<g key={g.id} opacity={at === null || at === i ? 1 : 0.45}>
							{series.map((s, n) => (
								<path
									key={s.key}
									fill={s.color}
									d={bar(middle(i) + (n ? 1 : -w - 1), y(g[s.key] || 0), w, HEIGHT - PAD.bottom - y(g[s.key] || 0))}
								/>
							))}
							{i % every === 0 && (
								<text x={middle(i)} y={HEIGHT - 6} textAnchor="middle" fontSize="12" fill="var(--c-faint)">
									{g.label}
								</text>
							)}
							<rect
								x={PAD.left + slot * i}
								y={0}
								width={slot}
								height={HEIGHT}
								fill="transparent"
								tabIndex={0}
								role="img"
								aria-label={`${g.tip || g.label}: ${series.map((s) => `${s.label} ${g[s.key] ?? "not recorded"}`).join(", ")}`}
								onPointerMove={() => setAt(i)}
								onFocus={() => setAt(i)}
								onBlur={() => setAt(null)}
							/>
						</g>
					))}
				</svg>
			)}
			{at !== null && groups[at] && (
				<Tip
					x={middle(at)}
					width={width}
					title={groups[at].tip || groups[at].label}
					items={series.map((s) => ({ label: s.label.toLowerCase(), value: groups[at][s.key] ?? "–", color: s.color }))}
				/>
			)}
		</div>
	);
}
