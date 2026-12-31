import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Logo from "../ui/Logo";
import { Button, Failed, Loading } from "../ui/controls";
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
	const link = "inline-flex h-10 items-center rounded-md px-4";
	return (
		<div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-16 pt-6">
			<Link to="/" className="self-start">
				<Logo />
			</Link>
			<main className="my-auto">
				{error ? (
					<Failed error={error} />
				) : !data ? (
					<Loading rows={3} />
				) : (
					<>
						<h1 className="text-2xl font-bold tracking-tight">Join {data.project_name}</h1>
						<p className="mt-2 text-base text-mid">
							{data.invited_by || "Someone"} invited you to {data.role === "viewer" ? "follow the work" : "work"} on this project.
						</p>
						<div className="mt-6 flex flex-wrap gap-2">
							{user ? (
								<Button variant="primary" size="lg" onClick={() => accept.mutate()} disabled={accept.isPending}>
									Join as {user.name}
								</Button>
							) : (
								<>
									<Link to="/signup" state={state} className={`${link} bg-accent font-semibold text-on-accent hover:bg-accent-hover`}>
										Create an account
									</Link>
									<Link to="/login" state={state} className={`${link} border border-line-strong hover:bg-hover`}>
										Sign in
									</Link>
								</>
							)}
						</div>
					</>
				)}
			</main>
		</div>
	);
}
