/** A property you can click: status, assignee, due date. Used as a picker trigger. */
export default function Chip({ className = "", bare = false, ...props }) {
	return (
		<button
			type="button"
			className={`inline-flex h-7 max-w-full items-center gap-1.5 rounded-md px-2 text-[13px] hover:bg-hover pointer-coarse:h-9 ${
				bare ? "" : "border border-line-strong"
			} ${className}`}
			{...props}
		/>
	);
}
