import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../lib/api";
import { keys, receiveIssues } from "../lib/queries";
import { MOD } from "../lib/platform";
import { Button } from "../ui/controls";
import { RichText } from "./bits";

/**
 * Saves when you click away. The text it was edited from goes along, so if a
 * teammate changed it meanwhile you are shown both versions and nothing is lost.
 */
export default function Description({ issue, editable }) {
	const client = useQueryClient();
	const [draft, setDraft] = useState(null);
	const [base, setBase] = useState("");
	const [conflict, setConflict] = useState(false);
	const current = issue.description || "";

	const edit = () => {
		setBase(current);
		setDraft(current);
	};
	const finish = () => {
		setDraft(null);
		setConflict(false);
	};

	const save = async (from = base) => {
		if (draft === from) return finish();
		try {
			const saved = await api.patch(`/tickets/${issue.id}`, { description: draft, base_description: from });
			receiveIssues(client, issue.project_id, [saved]);
			client.invalidateQueries({ queryKey: keys.history(issue.id) });
			finish();
		} catch (err) {
			if (err.status !== 409) return toast.error(`${err.message} Your text is still here.`);
			await client.refetchQueries({ queryKey: keys.issue(issue.id) });
			setConflict(true);
		}
	};

	if (draft === null) {
		if (!editable) return current ? <Body text={current} /> : <p className="text-faint">No description</p>;
		return (
			<div
				role="button"
				tabIndex={0}
				aria-label="Edit description"
				onClick={edit}
				onKeyDown={(e) => {
					if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
					e.preventDefault();
					edit();
				}}
				className="-mx-2 cursor-text rounded-md px-2 py-1.5 hover:bg-hover"
			>
				{current ? <Body text={current} /> : <span className="text-faint">Add a description</span>}
			</div>
		);
	}

	return (
		<div>
			<textarea
				autoFocus
				value={draft}
				onChange={(e) => setDraft(e.target.value)}
				onBlur={() => !conflict && save()}
				onKeyDown={(e) => {
					if ((e.metaKey || e.ctrlKey) && e.key === "Enter") e.currentTarget.blur();
					if (e.key === "Escape") {
						e.stopPropagation();
						finish();
					}
				}}
				maxLength={50000}
				aria-label="Description"
				className="field min-h-28 resize-none leading-relaxed [field-sizing:content]"
			/>
			{conflict ? (
				<div role="alert" className="mt-2 rounded-md border border-line-strong p-3">
					<p className="font-medium">Someone changed this while you were writing. Their version:</p>
					<div className="my-2 max-h-40 overflow-y-auto rounded bg-sunk p-2">
						<Body text={current || "(empty)"} />
					</div>
					<div className="flex gap-2">
						<Button size="sm" onClick={() => save(current)}>
							Save mine instead
						</Button>
						<Button size="sm" variant="ghost" onClick={finish}>
							Discard mine
						</Button>
					</div>
				</div>
			) : (
				<p className="mt-1 text-xs text-faint pointer-coarse:hidden">Saves when you click away, or press {MOD} ↵. Esc cancels.</p>
			)}
		</div>
	);
}

const Body = ({ text }) => (
	<div className="whitespace-pre-wrap break-words leading-relaxed">
		<RichText>{text}</RichText>
	</div>
);
