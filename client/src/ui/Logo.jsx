/**
 * The name, with an F whose lower arm is a card knocked loose: work on the move.
 * It drops in when the page loads and straightens up when you point at it.
 * `size` is the font size; everything else follows from it.
 */
export default function Logo({ size = 27, card = "fill-signal" }) {
	return (
		<span role="img" aria-label="Flux" className="logo inline-flex select-none items-baseline font-black leading-none tracking-[-0.05em]" style={{ fontSize: size }}>
			<svg viewBox="0 0 80 100" aria-hidden="true" className="mr-[0.04em] h-[0.7em] w-auto overflow-visible">
				<path fill="currentColor" d="M0 0H70V27H29V100H0Z" />
				<rect x="33" y="40" width="45" height="26" rx="3" className={`logo-card ${card}`} />
			</svg>
			<span aria-hidden="true">lux</span>
		</span>
	);
}
