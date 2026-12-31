import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const CHORES = [
	["Filling in forms", "Type one line. That files the bug, assigns it and says how urgent it is."],
	["Writing up standup", "Flux writes it from what moved on the board. You just read it."],
	["Closing issues by hand", "Connect GitHub or GitLab, and a commit that says “fixes APP-42” closes it for you."],
	["Finding out too late", "If the sprint won’t fit, Flux says so while you can still change it."],
];

/** What Flux is and why to pick it, as a to-do list that crosses itself off. */
export default function LandingWhy({ signedIn }) {
	return (
		<section aria-labelledby="why" className="bg-white">
			<div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
				<h2 id="why" className="text-[clamp(2.4rem,6vw,4.5rem)] font-extrabold leading-none tracking-[-0.045em]">
					Why Flux?
				</h2>
				<p className="mt-4 max-w-[38rem] text-lg leading-snug sm:text-xl">
					It’s one shared board that shows what needs doing, who’s on it and what’s next. And it takes a few things off your list:
				</p>
				<ul className="mt-8 sm:mt-10">
					{CHORES.map(([chore, instead]) => (
						<li key={chore} className="grid items-center gap-x-10 gap-y-2 border-t-2 border-coal py-5 md:grid-cols-[1.15fr_1fr]">
							<h3 className="text-[clamp(1.6rem,3.6vw,2.6rem)] font-bold leading-tight tracking-[-0.03em]">
								<s className="cross-off">{chore}</s>
							</h3>
							<p className="max-w-[30rem] text-pretty text-[17px] leading-snug">{instead}</p>
						</li>
					))}
				</ul>
				<div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t-2 border-coal pt-7">
					<p className="mr-auto text-xl font-bold tracking-tight sm:text-2xl">Got a team? Bring them along.</p>
					<Link
						to={signedIn ? "/my-issues" : "/signup"}
						state={{ keep: true }}
						className="inline-flex h-13 items-center gap-2 rounded-lg bg-coal px-5 text-lg font-bold text-white hover:bg-black max-sm:w-full max-sm:justify-center"
					>
						{signedIn ? "Open Flux" : "Sign up"} <ArrowRight size={20} />
					</Link>
				</div>
			</div>
		</section>
	);
}
