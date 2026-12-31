import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { keys, useAction, useIssueHistory } from "../lib/queries";
import { canManage } from "../lib/issues";
import { timeAgo } from "../lib/dates";
import { MOD } from "../lib/platform";
import Avatar from "../ui/Avatar";
import { Button, Menu, MenuItem } from "../ui/controls";
import { useAuthStore } from "../store/useAuthStore";
import { RichText } from "./bits";

/** A comment box that offers names after "@". */
function CommentBox({ members, initial = "", action, onSubmit, onCancel, busy }) {
	const [body, setBody] = useState(initial);
	const [mention, setMention] = useState(null); // { start, query, index }
	const ref = useRef(null);
	const matches = mention
		? members.filter((m) => m.name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 5)
		: [];

	const onChange = (e) => {
		const { value, selectionStart } = e.target;
		setBody(value);
		const at = /(?:^|\s)@([\p{L}\p{N}]{0,20})$/u.exec(value.slice(0, selectionStart));
		setMention(at ? { start: selectionStart - at[1].length, query: at[1], index: 0 } : null);
	};
	const insert = (person) => {
		const end = mention.start + mention.query.length;
		const caret = mention.start + person.name.length + 1;
		// Placed before the next keystroke, or fast typing lands in the wrong spot.
		flushSync(() => {
			setBody(`${body.slice(0, mention.start)}${person.name} ${body.slice(end)}`);
			setMention(null);
		});
		ref.current.focus();
		ref.current.setSelectionRange(caret, caret);
	};
	const submit = () => body.trim() && !busy && onSubmit(body.trim(), () => setBody(""));

	const onKeyDown = (e) => {
		if (matches.length > 0) {
			const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
			if (step) {
				e.preventDefault();
				return setMention({ ...mention, index: (mention.index + step + matches.length) % matches.length });
			}
			if (e.key === "Enter" || e.key === "Tab") {
				e.preventDefault();
				return insert(matches[mention.index]);
			}
		}
		if (e.key === "Escape") {
			e.stopPropagation();
			if (mention) setMention(null);
			else if (onCancel) onCancel();
			else e.currentTarget.blur();
		}
		if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
	};

	return (
		<div className="relative">
			<textarea
				ref={ref}
				value={body}
				onChange={onChange}
				onKeyDown={onKeyDown}
				onBlur={() => setMention(null)}
				rows={2}
				maxLength={10000}
				aria-label="Comment"
				placeholder="Write a comment. Use @ to mention someone"
				className="field max-h-72 resize-none [field-sizing:content]"
			/>
			{matches.length > 0 && (
				<ul className="pop absolute inset-x-0 bottom-full z-10 mb-1 rounded-lg bg-raised p-1 shadow-pop">
					{matches.map((m, i) => (
						<li key={m.id}>
							<button
								type="button"
								tabIndex={-1}
								// Before blur, which would close the list.
								onMouseDown={(e) => {
									e.preventDefault();
									insert(m);
								}}
								className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left ${i === mention.index ? "bg-hover" : ""}`}
							>
								<Avatar name={m.name} src={m.avatar_url} size={18} /> {m.name}
							</button>
						</li>
					))}
				</ul>
			)}
			{(body.trim() || onCancel) && (
				<div className="mt-2 flex items-center justify-end gap-2">
					{onCancel && (
						<Button size="sm" onClick={onCancel}>
							Cancel
						</Button>
					)}
					<Button size="sm" variant="primary" onClick={submit} disabled={!body.trim() || busy}>
						{action} <span className="text-xs font-normal opacity-80 pointer-coarse:hidden">{MOD} ↵</span>
					</Button>
				</div>
			)}
		</div>
	);
}

function Comment({ comment, issue, project }) {
	const me = useAuthStore((s) => s.user?.id);
	const [editing, setEditing] = useState(false);
	const path = `/tickets/${issue.id}/comments/${comment.id}`;
	const invalidate = [keys.issue(issue.id)];
	const update = useAction((body) => api.patch(path, { body }), { invalidate, onSuccess: () => setEditing(false) });
	const remove = useAction(() => api.del(path), { invalidate });
	const mine = comment.author_id === me;

	return (
		<li className="group flex gap-2.5">
			<Avatar name={comment.author_name || "Former member"} src={comment.author_avatar} size={24} className="mt-0.5" />
			<div className="min-w-0 flex-1">
				<div className="flex h-6 items-center gap-2">
					<span className="truncate font-semibold">{comment.author_name || "Former member"}</span>
					<span className="shrink-0 text-xs text-faint">
						{timeAgo(comment.created_at)}
						{comment.edited_at && " (edited)"}
					</span>
					{(mine || canManage(project.role)) && !editing && (
						<span className="ml-auto opacity-0 focus-within:opacity-100 group-hover:opacity-100 has-data-[state=open]:opacity-100 pointer-coarse:opacity-100">
							<Menu
								width="w-36"
								trigger={
									<button type="button" aria-label="Comment options" className="grid size-6 place-items-center rounded text-faint hover:bg-hover">
										<Ellipsis size={15} />
									</button>
								}
							>
								{mine && (
									<MenuItem icon={<Pencil />} onSelect={() => setEditing(true)}>
										Edit
									</MenuItem>
								)}
								<MenuItem icon={<Trash2 />} danger onSelect={() => remove.mutate()}>
									Delete
								</MenuItem>
							</Menu>
						</span>
					)}
				</div>
				{editing ? (
					<CommentBox
						members={project.members}
						initial={comment.body}
						action="Save"
						busy={update.isPending}
						onSubmit={(body) => update.mutate(body)}
						onCancel={() => setEditing(false)}
					/>
				) : (
					<div className="whitespace-pre-wrap break-words leading-relaxed">
						<RichText>{comment.body}</RichText>
					</div>
				)}
			</div>
		</li>
	);
}

function History({ issueId }) {
	const { data: entries, isPending } = useIssueHistory(issueId, true);
	if (isPending) return <p className="text-faint">Loading history</p>;
	if (!entries?.length) return <p className="text-faint">No changes recorded yet</p>;
	return (
		<ol className="space-y-2">
			{entries.map((e) => (
				<li key={e.id} className="flex items-baseline justify-between gap-3">
					<span className="min-w-0 break-words text-mid">
						<span className="font-medium text-ink">{e.user_name}</span> {e.message}
					</span>
					<time dateTime={e.created_at} className="shrink-0 text-xs text-faint">
						{timeAgo(e.created_at)}
					</time>
				</li>
			))}
		</ol>
	);
}

export default function Discussion({ issue, project, editable }) {
	const [tab, setTab] = useState("comments");
	const add = useAction((body) => api.post(`/tickets/${issue.id}/comments`, { body }), {
		invalidate: [keys.issue(issue.id)],
	});
	const tabClass = (id) =>
		`-mb-px border-b-2 pb-2 ${tab === id ? "border-accent font-semibold" : "border-transparent text-mid hover:text-ink"}`;

	return (
		<section>
			<div role="tablist" className="mb-4 flex gap-5 border-b border-line">
				<button type="button" role="tab" aria-selected={tab === "comments"} className={tabClass("comments")} onClick={() => setTab("comments")}>
					Comments {issue.comments.length > 0 && <span className="font-normal text-faint">{issue.comments.length}</span>}
				</button>
				<button type="button" role="tab" aria-selected={tab === "history"} className={tabClass("history")} onClick={() => setTab("history")}>
					History
				</button>
			</div>
			{tab === "history" ? (
				<History issueId={issue.id} />
			) : (
				<>
					{issue.comments.length > 0 && (
						<ol className="mb-5 space-y-4">
							{issue.comments.map((c) => (
								<Comment key={c.id} comment={c} issue={issue} project={project} />
							))}
						</ol>
					)}
					{editable ? (
						<CommentBox
							members={project.members}
							action="Comment"
							busy={add.isPending}
							onSubmit={(body, clear) => add.mutate(body, { onSuccess: clear })}
						/>
					) : (
						issue.comments.length === 0 && <p className="text-faint">No comments</p>
					)}
				</>
			)}
		</section>
	);
}
