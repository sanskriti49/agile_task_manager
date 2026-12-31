import { Link } from "react-router-dom";

/** The frame around signing up, signing in and joining: the homepage's colours, one question, one panel. */
export default function Welcome({ title, note, scene, children }) {
	return (
		<div className="light flex min-h-dvh flex-col overflow-x-clip bg-signal text-coal">
			<header className="mx-auto flex h-16 w-full max-w-6xl shrink-0 items-center px-5">
				<Link to="/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
					<svg viewBox="7 6 19 20" width="22" height="22" aria-hidden="true">
						<path fill="currentColor" d="M8 7h5v18H8zM15 7h10v5H15zM18 14h7v5h-7z" />
					</svg>
					Flux
				</Link>
			</header>
			<main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-x-16 gap-y-7 px-5 pb-12 pt-4 lg:grid-cols-[minmax(0,1fr)_25rem] lg:pb-20">
				<div className="min-w-0">
					<h1 className="text-balance text-[clamp(2.9rem,8.2vw,6.75rem)] font-extrabold leading-[0.92] tracking-[-0.05em] [overflow-wrap:anywhere]">{title}</h1>
					{note && <p className="mt-4 text-lg font-semibold leading-snug">{note}</p>}
					{scene && (
						<div aria-hidden="true" className="mt-7 lg:mt-10">
							{scene}
						</div>
					)}
				</div>
				<div className="rounded-2xl bg-white p-6 text-[15px] shadow-[0_28px_60px_-24px_rgb(0_0_0/0.5)] sm:p-7">{children}</div>
			</main>
		</div>
	);
}
