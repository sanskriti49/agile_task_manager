import { cloneElement } from "react";
import { Dialog as RDialog, DropdownMenu, Tooltip as RTooltip } from "radix-ui";
import { X } from "lucide-react";

const VARIANTS = {
	primary: "bg-accent text-on-accent font-semibold hover:bg-accent-hover disabled:opacity-50",
	default: "border border-line-strong bg-page hover:bg-hover disabled:opacity-50",
	ghost: "text-mid hover:bg-hover hover:text-ink disabled:opacity-50",
	danger: "bg-danger text-page font-semibold hover:opacity-90 disabled:opacity-50",
};

export function Button({ variant = "default", size = "md", className = "", type = "button", ...props }) {
	const sizing = size === "sm" ? "h-7 px-2.5 text-[13px]" : size === "lg" ? "h-10 px-4" : "h-8 px-3";
	return (
		<button
			type={type}
			className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md transition-colors ${sizing} ${VARIANTS[variant]} ${className}`}
			{...props}
		/>
	);
}

/** An icon alone always needs `label`; it doubles as the tooltip. */
export function IconButton({ label, keys, className = "", children, ...props }) {
	return (
		<Tooltip label={label} keys={keys}>
			<button
				type="button"
				aria-label={label}
				className={`inline-grid size-7 shrink-0 place-items-center rounded-md text-faint transition-colors hover:bg-hover hover:text-ink disabled:opacity-40 pointer-coarse:size-9 ${className}`}
				{...props}
			>
				{children}
			</button>
		</Tooltip>
	);
}

export function Kbd({ children }) {
	return (
		<kbd className="inline-grid h-5 min-w-5 place-items-center rounded border border-line bg-side px-1 font-sans text-[11px] text-mid">
			{children}
		</kbd>
	);
}

export function Tooltip({ label, keys, children }) {
	return (
		<RTooltip.Root>
			<RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
			<RTooltip.Portal>
				<RTooltip.Content
					sideOffset={5}
					className="pop z-[70] flex items-center gap-2 rounded-md bg-ink px-2 py-1 text-xs text-page"
				>
					{label}
					{keys && <span className="opacity-70">{keys}</span>}
				</RTooltip.Content>
			</RTooltip.Portal>
		</RTooltip.Root>
	);
}

export function Dialog({ open, onClose, title, description, children, width = "max-w-md", top = false }) {
	return (
		<RDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
			<RDialog.Portal>
				<RDialog.Overlay className="fixed inset-0 z-50 bg-black/35 dark:bg-black/60" />
				<RDialog.Content
					aria-describedby={description ? undefined : ""}
					// Without a field to focus, start on the dialog itself, not its close button.
					onOpenAutoFocus={(e) => {
						e.preventDefault();
						e.currentTarget.focus();
					}}
					className={`pop fixed inset-x-3 z-50 mx-auto max-h-[86dvh] overflow-y-auto rounded-xl bg-raised p-5 shadow-pop outline-none ${width} ${top ? "top-[8dvh]" : "top-[12dvh]"}`}
				>
					<div className="mb-4 flex items-start justify-between gap-4">
						<div>
							<RDialog.Title className="text-base font-semibold">{title}</RDialog.Title>
							{description && <RDialog.Description className="mt-1 text-mid">{description}</RDialog.Description>}
						</div>
						<RDialog.Close asChild>
							<button type="button" aria-label="Close" className="-mr-1 -mt-0.5 rounded-md p-1 text-faint hover:bg-hover hover:text-ink">
								<X size={16} />
							</button>
						</RDialog.Close>
					</div>
					{children}
				</RDialog.Content>
			</RDialog.Portal>
		</RDialog.Root>
	);
}

export function ConfirmDialog({ open, onClose, title, description, action, onConfirm, busy }) {
	return (
		<Dialog open={open} onClose={onClose} title={title} description={description}>
			<div className="flex justify-end gap-2">
				<Button onClick={onClose}>Cancel</Button>
				<Button variant="danger" onClick={onConfirm} disabled={busy}>
					{action}
				</Button>
			</div>
		</Dialog>
	);
}

export function Menu({ trigger, children, align = "end", width = "w-52" }) {
	return (
		<DropdownMenu.Root>
			<DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
			<DropdownMenu.Portal>
				<DropdownMenu.Content align={align} sideOffset={4} className={`pop z-[60] rounded-lg bg-raised p-1 shadow-pop ${width}`}>
					{children}
				</DropdownMenu.Content>
			</DropdownMenu.Portal>
		</DropdownMenu.Root>
	);
}

export function MenuItem({ icon, danger, children, ...props }) {
	return (
		<DropdownMenu.Item
			className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-highlighted:bg-hover data-disabled:cursor-default data-disabled:opacity-45 ${danger ? "text-danger" : ""}`}
			{...props}
		>
			{icon && cloneElement(icon, { size: 15, className: danger ? "" : "text-faint" })}
			{children}
		</DropdownMenu.Item>
	);
}

export const MenuLabel = ({ children }) => (
	<DropdownMenu.Label className="px-2 pb-1 pt-1.5 text-xs text-faint">{children}</DropdownMenu.Label>
);
export const MenuSeparator = () => <DropdownMenu.Separator className="my-1 h-px bg-line" />;

export function Field({ label, hint, error, children }) {
	return (
		<label className="block">
			<span className="mb-1 block text-[13px] font-medium text-mid">{label}</span>
			{children}
			{(error || hint) && (
				<span className={`mt-1 block text-[13px] ${error ? "text-danger" : "text-faint"}`}>{error || hint}</span>
			)}
		</label>
	);
}

export function Empty({ title, children, action }) {
	return (
		<div className="mx-auto max-w-sm px-6 py-14 text-center">
			<p className="font-semibold">{title}</p>
			{children && <p className="mt-1 text-mid">{children}</p>}
			{action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
		</div>
	);
}

export function Failed({ error, retry }) {
	return (
		<Empty title="This didn't load" action={retry && <Button onClick={() => retry()}>Try again</Button>}>
			{error?.message}
		</Empty>
	);
}

/** Placeholder rows in the shape of what is coming. */
export function Loading({ rows = 6, className = "h-9" }) {
	return (
		<div role="status" aria-label="Loading" className="space-y-2">
			{Array.from({ length: rows }, (_, i) => (
				<div key={i} className={`animate-pulse rounded-md bg-sunk ${className}`} />
			))}
		</div>
	);
}
