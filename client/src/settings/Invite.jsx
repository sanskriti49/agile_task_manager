import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Link2, Trash2 } from "lucide-react";
import { Button, IconButton } from "../ui/controls";
import { api } from "../lib/api";
import { useAction } from "../lib/queries";
import { formatDay } from "../lib/dates";
import { RolePicker } from "./RolePicker";
import { copy, roleLabel } from "./roles";

const linkFor = (token) => `${window.location.origin}/join/${token}`;
const copyLink = (token) => copy(linkFor(token), "Invite link copied. Send it to whoever should join.");

export default function Invite({ project, owner, invalidate }) {
	const [email, setEmail] = useState("");
	const [role, setRole] = useState("member");
	const key = ["invites", project.id];
	const { data: invites = [] } = useQuery({ queryKey: key, queryFn: () => api.get(`/projects/${project.id}/invites`) });
	const add = useAction((body) => api.post(`/projects/${project.id}/members`, body), {
		invalidate,
		success: "Added",
		onSuccess: () => setEmail(""),
	});
	const create = useAction(() => api.post(`/projects/${project.id}/invites`, { role }), {
		invalidate: [key],
		onSuccess: (invite) => copyLink(invite.token),
	});
	const revoke = useAction((id) => api.del(`/projects/${project.id}/invites/${id}`), { invalidate: [key] });
	const existing = invites.find((i) => i.role === role);

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center gap-2">
				<span className="text-mid">Join as</span>
				<RolePicker value={role} onChange={setRole} owner={owner} />
				<Button
					variant="primary"
					className="ml-auto"
					onClick={() => (existing ? copyLink(existing.token) : create.mutate())}
					disabled={create.isPending}
				>
					<Link2 size={15} /> Copy invite link
				</Button>
			</div>
			<form
				className="flex items-center gap-2"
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
					placeholder="Or the email of someone already on Flux"
					aria-label="Email of someone already on Flux"
					className="field min-w-0 flex-1"
				/>
				<Button type="submit" disabled={add.isPending}>
					Add
				</Button>
			</form>
			{invites.length > 0 && (
				<ul>
					{invites.map((i) => (
						<li key={i.id} className="flex min-h-9 items-center gap-2 text-[13px] text-mid">
							<span className="flex-1">
								{roleLabel(i.role)} link, works until {formatDay(i.expires_at.slice(0, 10))}
							</span>
							<IconButton label="Copy link" onClick={() => copyLink(i.token)}>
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
