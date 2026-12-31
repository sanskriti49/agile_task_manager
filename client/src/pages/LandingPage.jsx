import { Link } from "react-router-dom";
import { useTitle } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";
import LandingDemo from "./LandingDemo";

export default function LandingPage() {
	useTitle("");
	const token = useAuthStore((s) => s.token);
	return (
		<div className="light flex min-h-dvh flex-col overflow-x-clip bg-signal text-coal">
			<header className="mx-auto flex h-16 w-full max-w-6xl shrink-0 items-center gap-6 px-5 text-[15px]">
				<span className="mr-auto flex items-center gap-2 text-xl font-bold tracking-tight">
					<svg viewBox="7 6 19 20" width="22" height="22" aria-hidden="true">
						<path fill="currentColor" d="M8 7h5v18H8zM15 7h10v5H15zM18 14h7v5h-7z" />
					</svg>
					Flux
				</span>
				<Link to={token ? "/my-issues" : "/login"} className="font-semibold underline-offset-4 hover:underline">
					{token ? "Open Flux" : "Sign in"}
				</Link>
				{!token && (
					<Link to="/signup" state={{ keep: true }} className="rounded-lg bg-coal px-3.5 py-2 font-semibold text-white hover:bg-black">
						Sign up
					</Link>
				)}
			</header>
			<main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-8 pt-4 sm:pt-6">
				<p className="mb-2 text-[17px] font-semibold">The issue tracker for small software teams</p>
				<h1 className="mb-5 text-[clamp(2.9rem,10.2vw,8rem)] font-extrabold leading-[0.92] tracking-[-0.05em] sm:mb-7">
					<label htmlFor="answer">What needs doing?</label>
				</h1>
				<LandingDemo signedIn={Boolean(token)} />
			</main>
			<footer className="bg-coal text-white">
				<div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-5 text-[15px]">
					<p className="mr-auto">Coming from Jira? Bring your CSV.</p>
					<Link to="/terms" className="hover:underline">
						Terms
					</Link>
					<Link to="/privacy" className="hover:underline">
						Privacy
					</Link>
				</div>
			</footer>
		</div>
	);
}
