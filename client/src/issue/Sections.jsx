import { useRef, useState } from "react";
import { toast } from "sonner";
import { File as FileIcon, GitCommitHorizontal, Plus, X } from "lucide-react";
import { api, fileUrl } from "../lib/api";
import { keys, useAction } from "../lib/queries";
import { timeAgo } from "../lib/dates";
import Picker from "../ui/Picker";
import { StatusIcon } from "../ui/icons";
import { IconButton } from "../ui/controls";

export function Section({ title, count, action, children }) {
	return (
		<section>
			<div className="mb-1.5 flex h-7 items-center justify-between">
				<h3 className="font-semibold">
					{title} {count && <span className="ml-1 font-normal tabular-nums text-faint">{count}</span>}
				</h3>
				{action}
			</div>
			{children}
		</section>
	);
}

const REMOVE =
	"grid size-6 shrink-0 place-items-center rounded text-faint opacity-0 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100";

export function Subtasks({ issue, editable }) {
	const [title, setTitle] = useState("");
	const base = `/tickets/${issue.id}/subtasks`;
	const invalidate = [keys.issue(issue.id)];
	const add = useAction((t) => api.post(base, { title: t }), { invalidate });
	const update = useAction(({ id, ...patch }) => api.patch(`${base}/${id}`, patch), { invalidate });
	const remove = useAction((id) => api.del(`${base}/${id}`), { invalidate });
	const done = issue.subtasks.filter((s) => s.is_completed).length;
	if (!editable && issue.subtasks.length === 0) return null;

	return (
		<Section title="Subtasks" count={issue.subtasks.length > 0 && `${done} of ${issue.subtasks.length}`}>
			<ul>
				{issue.subtasks.map((s) => {
					// Tick at once; the refetch confirms it.
					const busy = update.isPending && update.variables.id === s.id;
					const checked = busy && "is_completed" in update.variables ? update.variables.is_completed : s.is_completed;
					return (
						<li key={s.id} className="group flex min-h-8 items-center gap-2.5">
							<input
								type="checkbox"
								checked={checked}
								disabled={!editable}
								aria-label={s.title}
								onChange={(e) => update.mutate({ id: s.id, is_completed: e.target.checked })}
								className="size-4 shrink-0 accent-(--c-done)"
							/>
							<input
								defaultValue={s.title}
								key={s.title}
								readOnly={!editable}
								aria-label="Subtask title"
								maxLength={255}
								onKeyDown={(e) => {
									if (e.key === "Enter") e.currentTarget.blur();
									if (e.key === "Escape") {
										e.stopPropagation();
										e.currentTarget.value = s.title;
										e.currentTarget.blur();
									}
								}}
								onBlur={(e) => {
									const next = e.target.value.trim();
									if (!next) e.target.value = s.title;
									else if (next !== s.title) update.mutate({ id: s.id, title: next });
								}}
								className={`min-w-0 flex-1 bg-transparent py-1 pointer-coarse:text-base ${checked ? "text-faint line-through" : ""}`}
							/>
							{editable && (
								<button type="button" aria-label={`Delete ${s.title}`} className={REMOVE} onClick={() => remove.mutate(s.id)}>
									<X size={14} />
								</button>
							)}
						</li>
					);
				})}
			</ul>
			{editable && (
				<form
					className="flex h-8 items-center gap-2.5"
					onSubmit={(e) => {
						e.preventDefault();
						if (!title.trim()) return;
						add.mutate(title.trim());
						setTitle("");
					}}
				>
					<Plus size={16} className="shrink-0 text-faint" aria-hidden="true" />
					<input
						value={title}
						onChange={(e) => setTitle(e.target.value)}
						maxLength={255}
						placeholder="Add a subtask"
						aria-label="Add a subtask"
						className="min-w-0 flex-1 bg-transparent pointer-coarse:text-base"
					/>
				</form>
			)}
		</Section>
	);
}

export function Links({ issue, issues, editable, onOpen }) {
	const invalidate = [keys.issue(issue.id)];
	const base = `/tickets/${issue.id}/dependencies`;
	const add = useAction((body) => api.post(base, body), { invalidate });
	const remove = useAction((id) => api.del(`${base}/${id}`), { invalidate });
	const linked = new Set([issue.id, ...issue.blocks.map((l) => l.task_id), ...issue.blockedBy.map((l) => l.task_id)]);
	const options = issues
		.filter((i) => !linked.has(i.id))
		.map((i) => ({ value: i.id, label: `${i.task_key} ${i.title}`, icon: <StatusIcon status={i.status} /> }));

	const group = (label, links, dependencyType) => (
		<div className="flex gap-3 py-0.5">
			<span className="w-20 shrink-0 py-1 text-mid">{label}</span>
			<div className="min-w-0 flex-1">
				{links.map((l) => (
					<div key={l.id} className="group flex h-7 items-center gap-2">
						<button type="button" onClick={() => onOpen(l)} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline">
							<StatusIcon status={l.status} />
							<span className="shrink-0 tabular-nums text-faint">{l.task_key}</span>
							<span className="truncate">{l.title}</span>
						</button>
						{editable && (
							<button type="button" aria-label={`Unlink ${l.task_key}`} className={REMOVE} onClick={() => remove.mutate(l.id)}>
								<X size={14} />
							</button>
						)}
					</div>
				))}
				{editable && (
					<Picker
						search
						options={options}
						value={undefined}
						placeholder="Find an issue"
						onChange={(id) => add.mutate({ dependsOnTaskId: id, dependencyType })}
						trigger={
							<button type="button" className="flex h-7 items-center gap-1 rounded text-faint hover:text-ink">
								<Plus size={14} /> Add
							</button>
						}
					/>
				)}
			</div>
		</div>
	);
	if (!editable && issue.blocks.length + issue.blockedBy.length === 0) return null;
	return (
		<Section title="Links">
			{(editable || issue.blockedBy.length > 0) && group("Blocked by", issue.blockedBy, "blocked_by")}
			{(editable || issue.blocks.length > 0) && group("Blocks", issue.blocks, "blocks")}
		</Section>
	);
}

const formatSize = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const MAX_SIZE = 25 * 1024 * 1024;

export function Attachments({ issue, editable }) {
	const input = useRef(null);
	const [over, setOver] = useState(false);
	const base = `/tickets/${issue.id}/attachments`;
	const invalidate = [keys.issue(issue.id)];
	const upload = useAction(
		async (files) => {
			for (const file of files) {
				if (file.size > MAX_SIZE) throw new Error(`${file.name} is over 25 MB`);
				const fileType = file.type || "application/octet-stream";
				const { uploadUrl, fileKey } = await api.post(`${base}/presigned-url`, {
					fileName: file.name,
					fileType,
					fileSize: file.size,
				});
				const res = await fetch(fileUrl(uploadUrl), { method: "PUT", body: file, headers: { "Content-Type": fileType } });
				if (!res.ok) throw new Error(`${file.name} didn't upload. Try again.`);
				await api.post(base, { fileName: file.name, fileKey, fileSize: file.size, mimeType: fileType });
			}
		},
		{ invalidate },
	);
	const remove = useAction((id) => api.del(`${base}/${id}`), { invalidate });

	const download = async (a) => {
		// Opened before the request, or the browser blocks it as a pop-up.
		const tab = window.open("", "_blank");
		try {
			const { url } = await api.get(`${base}/${a.id}/url`);
			if (tab) {
				tab.opener = null;
				tab.location = fileUrl(url);
			}
		} catch (err) {
			tab?.close();
			toast.error(err.message);
		}
	};
	if (!editable && issue.attachments.length === 0) return null;

	return (
		<Section
			title="Files"
			action={
				editable && (
					<>
						<input
							ref={input}
							type="file"
							multiple
							hidden
							onChange={(e) => {
								upload.mutate([...e.target.files]);
								e.target.value = "";
							}}
						/>
						<IconButton label="Attach a file" onClick={() => input.current.click()} disabled={upload.isPending}>
							<Plus size={16} />
						</IconButton>
					</>
				)
			}
		>
			<div
				onDragOver={(e) => {
					if (!editable || !e.dataTransfer.types.includes("Files")) return;
					e.preventDefault();
					setOver(true);
				}}
				onDragLeave={() => setOver(false)}
				onDrop={(e) => {
					if (!editable) return;
					e.preventDefault();
					setOver(false);
					if (e.dataTransfer.files.length) upload.mutate([...e.dataTransfer.files]);
				}}
				className={`rounded-md ${over ? "bg-accent-soft outline-1 outline-accent" : ""}`}
			>
				{issue.attachments.map((a) => (
					<div key={a.id} className="group flex h-8 items-center gap-2">
						<button type="button" onClick={() => download(a)} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline">
							<FileIcon size={15} className="shrink-0 text-faint" aria-hidden="true" />
							<span className="truncate">{a.file_name}</span>
							<span className="shrink-0 text-xs text-faint">{formatSize(Number(a.file_size))}</span>
						</button>
						{editable && (
							<button type="button" aria-label={`Delete ${a.file_name}`} className={REMOVE} onClick={() => remove.mutate(a.id)}>
								<X size={14} />
							</button>
						)}
					</div>
				))}
				{upload.isPending ? (
					<p role="status" className="py-1 text-faint">
						Uploading
					</p>
				) : (
					issue.attachments.length === 0 && (
						<button type="button" onClick={() => input.current.click()} className="py-1 text-faint hover:text-ink">
							Drop files here or choose them
						</button>
					)
				)}
			</div>
		</Section>
	);
}

export function Commits({ commits }) {
	if (commits.length === 0) return null;
	return (
		<Section title="Commits" count={String(commits.length)}>
			{commits.map((c) => {
				const line = (
					<>
						<GitCommitHorizontal size={15} className="shrink-0 text-faint" aria-hidden="true" />
						<code className="shrink-0 font-mono text-xs text-mid">{c.commit_hash.slice(0, 7)}</code>
						<span className="min-w-0 flex-1 truncate">{c.commit_message}</span>
						<span className="shrink-0 text-xs text-faint">{timeAgo(c.created_at)}</span>
					</>
				);
				const className = "flex h-8 items-center gap-2";
				return c.commit_url ? (
					<a key={c.id} href={c.commit_url} target="_blank" rel="noreferrer noopener" className={`${className} hover:underline`}>
						{line}
					</a>
				) : (
					<div key={c.id} className={className}>
						{line}
					</div>
				);
			})}
		</Section>
	);
}
