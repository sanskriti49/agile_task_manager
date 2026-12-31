import { ArrowRight } from "lucide-react";
import Logo from "../ui/Logo";
import { TypeIcon } from "../ui/icons";
import { useTitle } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";

const button = "fix inline-flex h-13 items-center gap-2 rounded-lg px-5 text-lg font-bold";

/**
 * A missing page or a crash. One letter of the big word is a card knocked loose,
 * as in the logo, and pointing at the way out puts it straight.
 * Crashes show this outside the router, so the links are plain ones.
 */
export default function ErrorPage({ crashed = false }) {
	useTitle(crashed ? "Something broke" : "Page not found");
	const token = useAuthStore((s) => s.token);
	const [before, after] = crashed ? ["Br", "ke"] : ["4", "4"];
	return (
		<div className="fixable light flex min-h-dvh flex-col overflow-x-clip bg-signal text-coal">
			<header className="mx-auto flex h-20 w-full max-w-6xl shrink-0 items-center px-5">
				<a href="/" className="rounded-md">
					<Logo size={46} card="fill-white" />
				</a>
			</header>
			<main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-14 pt-4">
				<div
					aria-hidden="true"
					className={`flex select-none items-end font-black leading-[0.74] tracking-[-0.05em] ${crashed ? "text-[min(31vw,23rem,62vh)]" : "text-[min(46vw,29rem,68vh)]"}`}
				>
					{before}
					<span
						className={`loose-card mx-[0.05em] flex shrink-0 flex-col justify-between rounded-[0.05em] bg-white p-[0.05em] shadow-[0_24px_40px_-18px_rgb(0_0_0/0.5)] ${crashed ? "h-[0.54em] w-[0.5em]" : "h-[0.7em] w-[0.58em]"}`}
					>
						{!crashed && (
							<span className="line-clamp-3 text-[clamp(0.8rem,2.1vw,1.6rem)] font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">
								Find {window.location.pathname}
							</span>
						)}
						<span className="mt-auto [&_svg]:size-[0.11em]">
							<TypeIcon type="bug" />
						</span>
					</span>
					{after}
				</div>
				<div className="mt-12 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 sm:mt-16">
					<div>
						<h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{crashed ? "Something broke on this page" : "There's no page here"}</h1>
						<p className="mt-2 text-lg font-medium">
							{crashed ? "Your saved work is safe. Reloading usually fixes it." : "The address may be mistyped or out of date."}
						</p>
					</div>
					<div className="flex flex-wrap gap-2.5">
						{crashed && (
							<button type="button" onClick={() => window.location.reload()} className={`${button} bg-coal text-white hover:bg-black`}>
								Reload
							</button>
						)}
						<a
							href={token ? "/my-issues" : "/"}
							className={`${button} ${crashed ? "border-2 border-coal hover:bg-coal/10" : "bg-coal text-white hover:bg-black"}`}
						>
							{token ? "Go to my issues" : "Go to the homepage"} {!crashed && <ArrowRight size={20} />}
						</a>
					</div>
				</div>
			</main>
		</div>
	);
}
