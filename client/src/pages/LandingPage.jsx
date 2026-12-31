import { Link } from "react-router-dom";
import { Ban } from "lucide-react";
import Avatar from "../ui/Avatar";
import { LogoMark } from "../ui/Logo";
import { PriorityIcon, StatusIcon } from "../ui/icons";
import { Kbd } from "../ui/controls";
import { useTitle } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";
import LandingDemo from "./LandingDemo";

function Line({ status, id, children, blocked }) {
	return (
		<div>
			<p className="flex min-h-8 items-center gap-2.5">
				<StatusIcon status={status} />
				<span className="w-14 shrink-0 tabular-nums text-faint">{id}</span>
				<span className="min-w-0 flex-1">{children}</span>
			</p>
			{blocked && (
				<p className="flex items-center gap-1.5 pl-6 text-[13px] text-danger">
					<Ban size={12} aria-hidden="true" /> Waiting on {blocked}
				</p>
			)}
		</div>
	);
}

const PARTS = [
	{
		title: "Standup writes itself",
		body: "Flux knows what each person finished, what they are on and what is in their way. Read it out, or paste it into chat and skip the meeting.",
		example: (
			<>
				<p className="mb-2 flex items-center gap-2.5 font-semibold">
					<Avatar name="Aria Chen" size={24} /> Aria Chen
				</p>
				<div className="grid grid-cols-[3rem_1fr] gap-x-2">
					<span className="pt-1.5 text-mid">Done</span>
					<Line status="done" id="APP-36">
						Make search work from any page
					</Line>
					<span className="pt-1.5 text-mid">Now</span>
					<Line status="inprogress" id="APP-38" blocked="APP-29 (Sam Okafor)">
						Let people sign in with a passkey
					</Line>
				</div>
			</>
		),
	},
	{
		title: "It tells you early when a sprint won't fit",
		body: "The forecast compares the pace you have kept with the pace you need, and shows the sum. If work is left at the end, pick where it goes and Flux moves all of it.",
		example: (
			<>
				<p className="text-xl font-semibold tracking-tight text-danger">Sprint 12 is behind</p>
				<p className="mt-1 text-mid">
					You finish about 2.5 points a day and need 4. At this pace about 9 points won't fit, so move something out now.
				</p>
			</>
		),
	},
	{
		title: "Everything has a key",
		body: "Create, move, assign and open issues without touching the mouse. Change status, priority, estimate or owner right on the card, with no edit screen in between.",
		example: (
			<dl className="grid gap-x-8 sm:grid-cols-2">
				{[
					["New issue", "C"],
					["Search anything", "⌘ K"],
					["Next card", "J"],
					["Assign to me", "I"],
					["Move along", "]"],
					["Plan the backlog", "P"],
				].map(([label, key]) => (
					<div key={label} className="flex items-center justify-between border-b border-line py-2">
						<dt>{label}</dt>
						<dd>
							<Kbd>{key}</Kbd>
						</dd>
					</div>
				))}
			</dl>
		),
	},
	{
		title: "Commits move the board",
		body: "Put the issue key in a commit message. The commit shows up on the issue, and “fixes” closes it. Works with GitHub and GitLab.",
		example: (
			<>
				<code className="block overflow-x-auto whitespace-nowrap rounded-md bg-sunk px-3 py-2.5 font-mono text-[13px]">
					git commit -m "fixes APP-43 use the store's time zone"
				</code>
				<p className="mt-3 flex items-center gap-2.5">
					<PriorityIcon priority="high" />
					<StatusIcon status="done" />
					<span className="text-faint">APP-43</span> Receipts show the wrong time zone
				</p>
			</>
		),
	},
];

export default function LandingPage() {
	useTitle("");
	const token = useAuthStore((s) => s.token);
	const start = token ? "/my-issues" : "/signup";
	const startLabel = token ? "Open Flux" : "Create an account";
	return (
		<div className="min-h-dvh bg-page">
			<div className="bg-signal text-coal">
				<header className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
					<span className="mr-auto flex items-center gap-2 text-xl font-bold tracking-tight">
						<svg viewBox="7 6 19 20" width="22" height="22" aria-hidden="true">
							<path fill="currentColor" d="M8 7h5v18H8zM15 7h10v5H15zM18 14h7v5h-7z" />
						</svg>
						Flux
					</span>
					{!token && (
						<Link to="/login" className="font-semibold hover:underline">
							Sign in
						</Link>
					)}
					<Link to={start} className="rounded-md bg-coal px-3.5 py-2 font-semibold text-white hover:bg-black">
						{startLabel}
					</Link>
				</header>
				<div className="mx-auto max-w-6xl px-5 pb-40 pt-12 sm:pt-20">
					<h1 className="max-w-4xl text-balance text-[clamp(2.6rem,7vw,5.25rem)] font-extrabold leading-[0.98] tracking-[-0.035em]">
						Track work as fast as you can type it
					</h1>
					<p className="mt-6 max-w-xl text-pretty text-lg font-medium leading-snug">
						Flux is an issue tracker for small software teams. Type one line and the issue is filed, assigned and estimated. Try it here, no account needed.
					</p>
				</div>
			</div>
			<div className="mx-auto -mt-32 max-w-6xl px-3 sm:px-5">
				<LandingDemo />
			</div>

			<main className="mx-auto max-w-6xl px-5">
				<div className="py-16 sm:py-24">
					{PARTS.map(({ title, body, example }) => (
						<section key={title} className="grid gap-x-16 gap-y-6 grid-cols-1 border-t border-line py-10 md:grid-cols-2 md:py-14">
							<div>
								<h2 className="max-w-md text-balance text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{title}</h2>
								<p className="mt-3 max-w-md text-base text-mid">{body}</p>
							</div>
							<div className="min-w-0 self-center text-[15px]">{example}</div>
						</section>
					))}
					<section className="border-t border-line pt-10 md:pt-14">
						<h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Moving from Jira</h2>
						<p className="mt-3 max-w-2xl text-base text-mid">
							Export your issues from Jira as CSV and drop the file into Settings. Titles, descriptions, statuses, priorities, types, points, labels, due dates and assignees come across. You can export the same way whenever you like, or run Flux on your own server.
						</p>
						<Link to={start} className="mt-6 inline-flex h-11 items-center rounded-md bg-accent px-5 text-base font-semibold text-on-accent hover:bg-accent-hover">
							{startLabel}
						</Link>
					</section>
				</div>
				<footer className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line py-6 text-mid">
					<LogoMark size={20} />
					<Link to="/terms" className="hover:text-ink">
						Terms
					</Link>
					<Link to="/privacy" className="hover:text-ink">
						Privacy
					</Link>
				</footer>
			</main>
		</div>
	);
}
