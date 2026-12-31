/** An F whose lower arm has slid across: a card on its way to the next column. */
export function LogoMark({ size = 22, className = "" }) {
	return (
		<svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true">
			<rect width="32" height="32" rx="7" fill="#ff5a1f" />
			<path fill="#17191c" d="M8 7h5v18H8zM15 7h10v5H15zM18 14h7v5h-7z" />
		</svg>
	);
}

export default function Logo({ size = 22 }) {
	return (
		<span className="inline-flex items-center gap-2 text-[17px] font-bold tracking-tight">
			<LogoMark size={size} />
			Flux
		</span>
	);
}
