import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Welcome from "./Welcome";
import { Loading } from "../ui/controls";
import { api } from "../lib/api";
import { keys, useAction } from "../lib/queries";
import { useTitle } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";

export default function JoinPage() {
	const { token: invite } = useParams();
	const navigate = useNavigate();
	const user = useAuthStore((s) => s.user);
	const { data, error } = useQuery({ queryKey: ["invite", invite], queryFn: () => api.get(`/invites/${invite}`) });
	const accept = useAction(() => api.post(`/invites/${invite}/accept`), {
		invalidate: [keys.projects],
		onSuccess: ({ projectId }) => navigate(`/p/${projectId}/board`, { replace: true }),
	});
	useTitle(data ? `Join ${data.project_name}` : "Join");

	const state = { from: `/join/${invite}`, project: data?.project_name };
	const big = "flex h-13 w-full items-center justify-center rounded-lg text-lg font-bold disabled:opacity-60";
	return (
		<Welcome
			title={data ? `Join ${data.project_name}` : error ? "No way in" : "One moment"}
			note={data && `${data.invited_by || "Someone"} invited you to ${data.role === "viewer" ? "follow the work" : "work"} on this project.`}
		>
			{error ? (
				<>
					<p className="mb-5 text-base">{error.message}. Ask for a new one.</p>
					<Link to="/" className={`${big} bg-coal text-white hover:bg-black`}>
						Go to Flux
					</Link>
				</>
			) : !data ? (
				<Loading rows={3} />
			) : user ? (
				<button type="button" className={`${big} bg-coal text-white hover:bg-black`} onClick={() => accept.mutate()} disabled={accept.isPending}>
					Join as {user.name}
				</button>
			) : (
				<div className="space-y-3">
					<Link to="/signup" state={state} className={`${big} bg-coal text-white hover:bg-black`}>
						Create an account
					</Link>
					<Link to="/login" state={state} className={`${big} border-2 border-coal hover:bg-coal/10`}>
						Sign in
					</Link>
				</div>
			)}
		</Welcome>
	);
}
