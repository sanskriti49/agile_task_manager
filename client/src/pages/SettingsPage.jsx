import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, RefreshCw, Trash2 } from "lucide-react";
import { PageHeader } from "../ui/Page";
import Avatar from "../ui/Avatar";
import Chip from "../ui/Chip";
import Picker from "../ui/Picker";
import { StatusIcon } from "../ui/icons";
import { Button, ConfirmDialog, Dialog, Failed, Field, IconButton, Loading } from "../ui/controls";
import ImportExport from "../settings/ImportExport";
import { api, API_ORIGIN } from "../lib/api";
import { keys, useAction, useProject } from "../lib/queries";
import { canEdit, canManage, STATUSES } from "../lib/issues";
import { formatDay } from "../lib/dates";
import { useAuthStore } from "../store/useAuthStore";

const ROLES = [
	{ value: "admin", label: "Admin", hint: "Manages people" },
	{ value: "member", label: "Member", hint: "Edits issues" },
	{ value: "viewer", label: "Viewer", hint: "Reads only" },
];
const roleLabel = (role) => (role === "owner" ? "Owner" : ROLES.find((r) => r.value === role)?.label);

const copy = (text) =>
	navigator.clipboard.writeText(text).then(
		() => toast("Copied"),
		() => toast.error("Your browser blocked copying"),
	);

function Section({ title, about, children }) {
	return (
		<section className="grid gap-x-10 gap-y-4 border-t border-line py-7 md:grid-cols-[200px_1fr]">
			<div>
				<h2 className="font-semibold">{title}</h2>
				{about && <p className="mt-1 text-[13px] text-mid">{about}</p>}
			</div>
			<div className="min-w-0">{children}</div>
		</section>
	);
}

function General({ project, invalidate }) {
	const [form, setForm] = useState({ name: project.name, key: project.key, description: project.description || "" });
	const save = useAction((body) => api.patch(`/projects/${project.id}`, body), {
		invalidate: [...invalidate, keys.issues(project.id)],
		success: "Saved",
	});
	const readOnly = !canManage(project.role);
	const field = (name) => ({ value: form[name], readOnly, className: "field", onChange: (e) => setForm({ ...form, [name]: e.target.value }) });
	const changed = ["name", "key", "description"].some((k) => form[k] !== (project[k] || ""));
	return (
		<form
			className="max-w-md space-y-4"
			onSubmit={(e) => {
				e.preventDefault();
				save.mutate(form);
			}}
		>
			<Field label="Name">
				<input {...field("name")} required maxLength={100} />
			</Field>
			<Field label="Key" hint="Changing it renames every existing issue, so old links and commit messages stop matching.">
				<input {...field("key")} className="field w-32! uppercase" required minLength={2} maxLength={10} pattern="[A-Za-z][A-Za-z0-9]+" />
			</Field>
			<Field label="Description">
				<textarea {...field("description")} rows={2} maxLength={2000} />
			</Field>
			{!readOnly && (
				<Button type="submit" variant="primary" disabled={!changed || save.isPending}>
					Save
				</Button>
			)}
		</form>
	);
}

function RolePicker({ value, onChange, owner, disabled }) {
	return (
		<Picker
			align="end"
			value={value}
			onChange={onChange}
			disabled={disabled}
			options={owner ? ROLES : ROLES.slice(1)}
			trigger={<Chip disabled={disabled} bare={disabled}>{roleLabel(value)}</Chip>}
		/>
	);
}

function People({ project, invalidate }) {
	const me = useAuthStore((s) => s.user);
	const navigate = useNavigate();
	const [removing, setRemoving] = useState(null);
	const base = `/projects/${project.id}/members`;
	const setRole = useAction(({ id, role }) => api.patch(`${base}/${id}`, { role }), { invalidate });
	const remove = useAction((id) => api.del(`${base}/${id}`), {
		invalidate: [...invalidate, keys.issues(project.id)],
		onSuccess: (_, id) => {
			setRemoving(null);
			if (id === me.id) navigate("/projects");
		},
	});
	const owner = project.role === "owner";
	const manages = canManage(project.role);

	return (
		<>
			<ul>
				{project.members.map((m) => {
					const isMe = m.id === me.id;
					const editable = manages && m.role !== "owner" && !isMe && (owner || m.role !== "admin");
					return (
						<li key={m.id} className="flex min-h-12 items-center gap-3 border-b border-line">
							<Avatar name={m.name} src={m.avatar_url} size={28} />
							<div className="min-w-0 flex-1">
								<p className="truncate">
									{m.name} {isMe && <span className="text-faint">(you)</span>}
								</p>
								<p className="truncate text-[13px] text-faint">{m.email}</p>
							</div>
							<RolePicker value={m.role} owner={owner} disabled={!editable} onChange={(role) => setRole.mutate({ id: m.id, role })} />
							{editable ? (
								<IconButton label={`Remove ${m.name}`} onClick={() => setRemoving(m)}>
									<Trash2 size={15} />
								</IconButton>
							) : isMe && !owner ? (
								<Button size="sm" onClick={() => setRemoving(m)}>
									Leave
								</Button>
							) : (
								<span className="w-7" />
							)}
						</li>
					);
				})}
			</ul>
			{manages && <Invite project={project} owner={owner} invalidate={invalidate} />}
			<ConfirmDialog
				open={Boolean(removing)}
				onClose={() => setRemoving(null)}
				title={removing?.id === me.id ? `Leave ${project.name}?` : `Remove ${removing?.name}?`}
				description="Issues assigned to them become unassigned. What they wrote stays."
				action={removing?.id === me.id ? "Leave project" : "Remove"}
				onConfirm={() => remove.mutate(removing.id)}
				busy={remove.isPending}
			/>
		</>
	);
}

function Invite({ project, owner, invalidate }) {
	const [email, setEmail] = useState("");
	const [role, setRole] = useState("member");
	const key = ["invites", project.id];
	const { data: invites = [] } = useQuery({ queryKey: key, queryFn: () => api.get(`/projects/${project.id}/invites`) });
	const add = useAction((body) => api.post(`/projects/${project.id}/members`, body), {
		invalidate,
		success: "Added",
		onSuccess: () => setEmail(""),
	});
	const linkFor = (token) => `${window.location.origin}/join/${token}`;
	const create = useAction(() => api.post(`/projects/${project.id}/invites`, { role }), {
		invalidate: [key],
		onSuccess: (invite) => copy(linkFor(invite.token)),
	});
	const revoke = useAction((id) => api.del(`/projects/${project.id}/invites/${id}`), { invalidate: [key] });

	return (
		<div className="mt-5">
			<form
				className="flex flex-wrap items-center gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					add.mutate({ email, role });
				}}
			>
				<input
					type="email"
					required
					value={email}
					onChange={(e) => setEmail(e.target.value)}
					placeholder="Email of someone with an account"
					aria-label="Email"
					className="field min-w-52 flex-1"
				/>
				<RolePicker value={role} onChange={setRole} owner={owner} />
				<Button type="submit" disabled={add.isPending}>
					Add
				</Button>
				<Button variant="primary" onClick={() => create.mutate()} disabled={create.isPending}>
					Copy invite link
				</Button>
			</form>
			{invites.length > 0 && (
				<ul className="mt-4">
					{invites.map((i) => (
						<li key={i.id} className="flex min-h-9 items-center gap-2 text-[13px] text-mid">
							<span className="flex-1">
								{roleLabel(i.role)} link, works until {formatDay(i.expires_at.slice(0, 10))}
							</span>
							<IconButton label="Copy link" onClick={() => copy(linkFor(i.token))}>
								<Copy size={14} />
							</IconButton>
							<IconButton label="Revoke link" onClick={() => revoke.mutate(i.id)}>
								<Trash2 size={14} />
							</IconButton>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

function WipLimits({ project, invalidate }) {
	const save = useAction((body) => api.put(`/projects/${project.id}/wip-limits`, body), { invalidate });
	const readOnly = !canManage(project.role);
	return (
		<div className="flex flex-wrap gap-x-6 gap-y-3">
			{STATUSES.filter((s) => s.id !== "done" && s.id !== "backlog").map((s) => {
				const current = project.wipLimits?.[s.id] ?? "";
				return (
					<label key={s.id} className="flex items-center gap-2">
						<StatusIcon status={s.id} /> {s.label}
						<input
							key={current}
							type="number"
							min={1}
							max={999}
							defaultValue={current}
							readOnly={readOnly}
							placeholder="None"
							className="field w-20!"
							onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
							onBlur={(e) => {
								const limit = e.target.value === "" ? null : Number(e.target.value);
								if (!e.target.checkValidity()) e.target.value = current;
								else if ((limit ?? "") !== current) save.mutate({ columnId: s.id, limit });
							}}
						/>
					</label>
				);
			})}
		</div>
	);
}

function Webhook({ project }) {
	const key = ["webhook", project.id];
	const { data } = useQuery({ queryKey: key, queryFn: () => api.get(`/projects/${project.id}/webhook`) });
	const rotate = useAction(() => api.post(`/projects/${project.id}/webhook`), { invalidate: [key], success: "New secret created. Update it at your Git host." });
	const [shown, setShown] = useState(false);
	const url = `${API_ORIGIN || window.location.origin}/api/webhooks/git/${project.id}`;
	const row = (label, value, visible, extra) => (
		<div>
			<p className="mb-1 text-[13px] font-medium text-mid">{label}</p>
			<div className="flex items-center gap-1">
				<code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md bg-sunk px-2.5 py-1.5 font-mono text-[13px]">{visible}</code>
				{extra}
				<IconButton label={`Copy ${label.toLowerCase()}`} onClick={() => copy(value)}>
					<Copy size={14} />
				</IconButton>
			</div>
		</div>
	);
	return (
		<div className="max-w-xl space-y-4">
			<p className="text-mid">
				Write an issue key in a commit message and the commit appears on that issue. <code className="font-mono text-[13px]">fixes {project.key}-12</code> also marks it done.
			</p>
			{row("URL", url, url)}
			{data &&
				row(
					"Secret",
					data.secret,
					shown ? data.secret : "•".repeat(24),
					<>
						<Button size="sm" variant="ghost" onClick={() => setShown(!shown)}>
							{shown ? "Hide" : "Show"}
						</Button>
						<IconButton label="Replace secret" onClick={() => rotate.mutate()}>
							<RefreshCw size={14} />
						</IconButton>
					</>,
				)}
			<p className="text-[13px] text-mid">
				On GitHub: Settings, Webhooks, Add webhook. Choose content type application/json and the push event. On GitLab, paste the secret as the secret token.
			</p>
		</div>
	);
}

function DeleteProject({ project }) {
	const navigate = useNavigate();
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const remove = useAction(() => api.del(`/projects/${project.id}`), {
		invalidate: [keys.projects, keys.myWork],
		success: `${project.name} deleted`,
		onSuccess: () => navigate("/projects"),
	});
	return (
		<>
			<Button className="text-danger!" onClick={() => setOpen(true)}>
				Delete project
			</Button>
			<Dialog
				open={open}
				onClose={() => setOpen(false)}
				title={`Delete ${project.name}?`}
				description="Every issue, sprint, comment and file in it is deleted for everyone. This can't be undone."
			>
				<form
					className="space-y-4"
					onSubmit={(e) => {
						e.preventDefault();
						remove.mutate();
					}}
				>
					<Field label={`Type ${project.key} to confirm`}>
						<input autoFocus className="field" value={typed} onChange={(e) => setTyped(e.target.value)} />
					</Field>
					<div className="flex justify-end gap-2">
						<Button onClick={() => setOpen(false)}>Cancel</Button>
						<Button type="submit" variant="danger" disabled={typed.trim().toUpperCase() !== project.key || remove.isPending}>
							Delete project
						</Button>
					</div>
				</form>
			</Dialog>
		</>
	);
}

export default function SettingsPage() {
	const { id } = useParams();
	const { data: project, error, refetch } = useProject(id);
	const invalidate = [keys.project(id), keys.projects];
	return (
		<>
			<PageHeader title="Settings" />
			<div className="flex-1 overflow-y-auto px-4 pb-14 lg:px-6">
				<div className="max-w-4xl">
					{error ? (
						<Failed error={error} retry={refetch} />
					) : !project ? (
						<Loading />
					) : (
						<div key={project.id}>
							<Section title="Project">
								<General key={`${project.name}${project.key}${project.description}`} project={project} invalidate={invalidate} />
							</Section>
							<Section title="People" about="An invite link works for anyone you send it to, account or not.">
								<People project={project} invalidate={invalidate} />
							</Section>
							<Section title="Work in progress" about="The column turns red on the board when it holds more than this.">
								<WipLimits project={project} invalidate={invalidate} />
							</Section>
							<Section title="Import and export" about="Reads the CSV that Jira exports from its issue search. Your data can leave the same way.">
								<ImportExport project={project} editable={canEdit(project.role)} />
							</Section>
							{canManage(project.role) && (
								<Section title="Git">
									<Webhook project={project} />
								</Section>
							)}
							{project.role === "owner" && (
								<Section title="Delete">
									<DeleteProject project={project} />
								</Section>
							)}
						</div>
					)}
				</div>
			</div>
		</>
	);
}
