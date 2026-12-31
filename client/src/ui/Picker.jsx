import { useState } from "react";
import { Popover } from "radix-ui";
import { Command } from "cmdk";
import { Check } from "lucide-react";

/**
 * One picker for every property: click, type a few letters, press Enter.
 * Options are `{ value, label, icon?, hint? }`. With `multi`, `value` is an array.
 */
export default function Picker({
	trigger,
	options,
	value,
	onChange,
	placeholder = "Search",
	multi = false,
	create,
	align = "start",
	disabled = false,
	search = options.length > 6 || Boolean(create),
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const selected = multi ? value : [value];

	const pick = (next) => {
		if (multi) {
			onChange(value.includes(next) ? value.filter((v) => v !== next) : [...value, next]);
			setQuery("");
			return;
		}
		setOpen(false);
		if (next !== value) onChange(next);
	};

	if (disabled) return trigger;

	const text = query.trim();
	const canCreate = create && text && !options.some((o) => o.label.toLowerCase() === text.toLowerCase());

	return (
		<Popover.Root
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				setQuery("");
			}}
		>
			<Popover.Trigger asChild onClick={(e) => e.stopPropagation()}>
				{trigger}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Content
					align={align}
					sideOffset={4}
					collisionPadding={8}
					// Clicks inside must not reach the card or row the trigger sits on.
					onClick={(e) => e.stopPropagation()}
					onKeyDown={(e) => e.stopPropagation()}
					className="pop z-[60] w-56 rounded-lg bg-raised shadow-pop outline-none"
				>
					<Command loop defaultValue={multi ? undefined : options.find((o) => o.value === value)?.label}>
						<Command.Input
							autoFocus
							value={query}
							onValueChange={setQuery}
							placeholder={placeholder}
							aria-label={placeholder}
							className={
								search ? "w-full border-b border-line bg-transparent px-3 py-2 pointer-coarse:text-base" : "sr-only"
							}
						/>
						<Command.List className="max-h-64 overflow-y-auto p-1">
							{!canCreate && (
								<Command.Empty className="px-2 py-3 text-center text-faint">
									{create ? "Type to add one" : "No matches"}
								</Command.Empty>
							)}
							{options.map((o) => (
								<Command.Item
									key={String(o.value)}
									value={o.label}
									keywords={o.keywords}
									onSelect={() => pick(o.value)}
									className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 data-[selected=true]:bg-hover"
								>
									{o.icon}
									<span className="min-w-0 flex-1 truncate">{o.label}</span>
									{o.hint && <span className="text-xs text-faint">{o.hint}</span>}
									{selected.includes(o.value) && <Check size={14} className="shrink-0 text-accent" />}
								</Command.Item>
							))}
							{canCreate && (
								<Command.Item
									value={text}
									onSelect={() => {
										const made = create(text);
										if (made !== undefined) pick(made);
									}}
									className="cursor-pointer rounded-md px-2 py-1.5 data-[selected=true]:bg-hover"
								>
									Add “{text}”
								</Command.Item>
							)}
						</Command.List>
					</Command>
				</Popover.Content>
			</Popover.Portal>
		</Popover.Root>
	);
}
