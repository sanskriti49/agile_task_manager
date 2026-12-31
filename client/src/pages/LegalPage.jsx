import { Link } from "react-router-dom";
import Logo from "../ui/Logo";
import { useTitle } from "../lib/hooks";

const PAGES = {
	terms: {
		title: "Terms of Service",
		sections: [
			[
				"1. Acceptance of Terms",
				"By creating an account or accessing the FLUX Agile Task Management service (\"Service\"), provided by FLUX Technologies Inc., you agree to be bound by these Terms of Service. These terms govern all workspace operations, real-time board updates, and API interactions.",
			],
			[
				"2. Realtime Workspace Usage",
				"FLUX utilizes WebSockets (Socket.io) to synchronize drag-and-drop ticket movements instantly across connected clients. You are responsible for ensuring that only authorized team members gain access to your active workspace rooms.",
			],
			[
				"3. Polyglot Data Architecture",
				"FLUX employs a dual-database architecture: PostgreSQL for structured relational business data (users, permissions, boards) and MongoDB for high-volume audit logging and activity streams. Data stored within your workspace remains your exclusive property.",
			],
			[
				"4. Acceptable Usage & Limits",
				"You agree not to exploit rate limits, flood WebSocket message servers, or attempt unauthorized cross-tenant data extraction.",
			],
			[
				"5. Termination & Data Export",
				"You may close your account at any time. Upon termination, FLUX provides automated export tools to retrieve your project history in standard JSON/CSV formats.",
			],
		],
	},
	privacy: {
		title: "Privacy Policy & Security",
		sections: [
			[
				"1. Data Collection & Logs",
				"We collect account identifiers (email, name, OAuth avatar) and workspace telemetry required to operate Kanban boards and sprint metrics. High-volume audit logs are stored securely in MongoDB collections.",
			],
			[
				"2. WebSockets Telemetry",
				"Real-time cursor positions and card movement offsets are transmitted over TLS-encrypted WebSocket rooms and are never sold or shared with third-party advertisers.",
			],
			[
				"3. Encryption & Storage",
				"All data in transit is encrypted using TLS 1.3. Databases are encrypted at rest using AES-256 standards with automated multi-region backups.",
			],
			[
				"4. User Rights & Compliance",
				"FLUX complies fully with GDPR and CCPA guidelines. To request data deletion or privacy inquiries, contact privacy@fluxapp.dev.",
			],
		],
	},
};

export default function LegalPage({ page }) {
	const { title, sections } = PAGES[page];
	useTitle(title);
	const tab = (id, label) => (
		<Link
			to={`/${id}`}
			aria-current={page === id ? "page" : undefined}
			className={page === id ? "font-semibold" : "text-mid hover:text-ink"}
		>
			{label}
		</Link>
	);
	return (
		<div className="mx-auto max-w-2xl px-5 py-6">
			<header className="mb-14 flex items-center justify-between">
				<Link to="/">
					<Logo />
				</Link>
				<nav className="flex gap-5">
					{tab("terms", "Terms")}
					{tab("privacy", "Privacy")}
				</nav>
			</header>
			<main className="pb-20 text-base leading-relaxed">
				<h1 className="text-3xl font-bold tracking-tight">{title}</h1>
				<p className="mt-2 text-mid">Last updated: August 1, 2026. Applies to all FLUX Cloud &amp; Self-Hosted Workspaces.</p>
				{sections.map(([heading, body]) => (
					<section key={heading} className="mt-9">
						<h2 className="text-lg font-semibold">{heading}</h2>
						<p className="mt-2">{body}</p>
					</section>
				))}
			</main>
		</div>
	);
}
