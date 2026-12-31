import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useCreateIssue } from "../lib/queries";
import { parseQuickAdd } from "../lib/issues";
import { useAuthStore } from "../store/useAuthStore";
import { Button } from "../ui/controls";
import { Parsed } from "./Parsed";

/** Type a line, press Enter, keep going. The box stays open for the next one. */
export default function QuickAdd({ projectId, members, defaults, className = "", autoOpen = false }) {
	const me = useAuthStore((s) => s.user?.id);
	const [open, setOpen] = useState(autoOpen);
	const [text, setText] = useState("");
	const create = useCreateIssue();
	const box = useRef(null);
	const { title, fields } = parseQuickAdd(text, { members, me });

	useEffect(() => {
		if (open) box.current?.scrollIntoView({ block: "nearest" });
	}, [open, create.data]);

	if (!open) {
		return (
			<button
				type="button"
				onClick={() => setOpen(true)}
				className={`flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-left text-faint hover:bg-hover hover:text-ink pointer-coarse:h-10 ${className}`}
			>
				<Plus size={15} /> Add issue
			</button>
		);
	}
	const add = () => {
		if (!title) return;
		create.mutate({ projectId, ...defaults, ...fields, title }, { onError: () => setText((t) => t || text) });
		setText("");
	};
	return (
		<div ref={box} className="rounded-md border border-accent bg-page px-2.5 py-2">
			<textarea
				autoFocus
				rows={1}
				value={text}
				maxLength={255}
				aria-label="New issue title"
				placeholder="What needs doing?"
				onChange={(e) => setText(e.target.value.replace(/\n/g, " "))}
				onKeyDown={(e) => {
					if (e.key === "Escape") {
						e.stopPropagation();
						setText("");
						setOpen(false);
					}
					if (e.key !== "Enter") return;
					e.preventDefault();
					add();
				}}
				onBlur={() => !text.trim() && setOpen(false)}
				className="block w-full resize-none bg-transparent [field-sizing:content] pointer-coarse:text-base"
			/>
			<Parsed fields={fields} members={members} />
			{text.trim() && (
				<div className="mt-2 flex items-end justify-between gap-2">
					<p className="text-xs text-faint">{Object.keys(fields).length === 0 && "Add !high, @name or 3pt to set more"}</p>
					<Button size="sm" variant="primary" disabled={!title} onMouseDown={(e) => e.preventDefault()} onClick={add}>
						Add
					</Button>
				</div>
			)}
		</div>
	);
}
