import React, { useState } from "react";
import {
	X,
	Server,
	Database,
	Cloud,
	Radio,
	Layers,
	ShieldCheck,
	Cpu,
	Zap,
	Workflow,
	ArrowRight,
	ExternalLink,
	CheckCircle2,
} from "lucide-react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";

export default function SystemArchitectureModal() {
	const isOpen = useWorkspaceStore((state) => state.isArchitectureModalOpen);
	const setIsOpen = useWorkspaceStore((state) => state.setIsArchitectureModalOpen);
	const [activeTab, setActiveTab] = useState("overview");

	React.useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (e) => {
			if (e.key === "Escape") setIsOpen(false);
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isOpen, setIsOpen]);

	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs work-sans animate-in fade-in duration-200">
			<div className="bg-white dark:bg-slate-900 w-full max-w-4xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
				{/* Header */}
				<div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
					<div className="flex items-center gap-3">
						<div className="h-10 w-10 rounded-2xl bg-teal-500/10 dark:bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center">
							<Cpu className="h-5 w-5" />
						</div>
						<div>
							<div className="flex items-center gap-2">
								<h2 className="display text-base font-bold text-slate-900 dark:text-slate-100">
									Flux System Architecture & Cloud Design
								</h2>
								<span className="text-[10px] font-bold uppercase bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 px-2 py-0.5 rounded-full">
									Enterprise Ready
								</span>
							</div>
							<p className="text-xs text-slate-400">
								Interactive blueprint of Polyglot Persistence, AWS S3 Offloading, and Real-Time Sync
							</p>
						</div>
					</div>
					<button
						onClick={() => setIsOpen(false)}
						className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
					>
						<X className="h-5 w-5" />
					</button>
				</div>

				{/* Tabs Navigation */}
				<div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
					{[
						{ id: "overview", label: "Topology & Data Flow", icon: Workflow },
						{ id: "aws", label: "AWS Cloud & S3 Presigned I/O", icon: Cloud },
						{ id: "polyglot", label: "Polyglot Database Tier", icon: Database },
						{ id: "differentiators", label: "Flux vs Jira / Linear", icon: Zap },
					].map((tab) => {
						const Icon = tab.icon;
						const isActive = activeTab === tab.id;
						return (
							<button
								key={tab.id}
								onClick={() => setActiveTab(tab.id)}
								className={`flex items-center gap-1.5 px-3.5 py-2.5 font-bold border-b-2 transition-all ${
									isActive
										? "border-teal-500 text-teal-600 dark:text-teal-400"
										: "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
								}`}
							>
								<Icon className="h-3.5 w-3.5" />
								<span>{tab.label}</span>
							</button>
						);
					})}
				</div>

				{/* Content Body */}
				<div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
					{activeTab === "overview" && (
						<div className="space-y-6">
							<div className="grid grid-cols-1 md:grid-cols-4 gap-3">
								<div className="p-4 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-900/40">
									<div className="flex items-center justify-between text-teal-600 dark:text-teal-400 mb-2 font-bold">
										<span>1. Frontend Client</span>
										<Layers className="h-4 w-4" />
									</div>
									<p className="text-[11px] text-slate-500 dark:text-slate-400">
										React 19 SPA + Tailwind CSS + Zustand State Store. Command palette shortcuts and optimistic UI rollbacks.
									</p>
								</div>

								<div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-900/40">
									<div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 mb-2 font-bold">
										<span>2. Node.js API Tier</span>
										<Server className="h-4 w-4" />
									</div>
									<p className="text-[11px] text-slate-500 dark:text-slate-400">
										Express 5 + Cycle-Safe Directed Acyclic Graph (DAG) validation + DORA sprint telemetry engine.
									</p>
								</div>

								<div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
									<div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-2 font-bold">
										<span>3. Realtime Layer</span>
										<Radio className="h-4 w-4" />
									</div>
									<p className="text-[11px] text-slate-500 dark:text-slate-400">
										Socket.io live collaborator presence & event broadcasts backed by Redis Pub/Sub cluster adapter.
									</p>
								</div>

								<div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40">
									<div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2 font-bold">
										<span>4. Storage & DBs</span>
										<Database className="h-4 w-4" />
									</div>
									<p className="text-[11px] text-slate-500 dark:text-slate-400">
										PostgreSQL (ACID task graphs) + MongoDB (Event audit log) + AWS S3 (Direct Presigned Uploads).
									</p>
								</div>
							</div>

							<div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
								<h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm mb-2 flex items-center gap-2">
									<ShieldCheck className="h-4 w-4 text-teal-600" />
									Cycle-Safe Dependency Algorithm (Topological DAG)
								</h4>
								<p className="text-xs text-slate-600 dark:text-slate-400">
									When linking issues (e.g. <em>Task A Blocks Task B</em>), Flux runs a Depth-First Search (DFS) cycle-detection traversal in Node.js before inserting into PostgreSQL. This guarantees the task dependency graph remains an acyclic DAG and prevents deadlocks.
								</p>
							</div>
						</div>
					)}

					{activeTab === "aws" && (
						<div className="space-y-4">
							<div className="p-4 rounded-2xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/60">
								<h4 className="font-bold text-teal-900 dark:text-teal-300 text-sm mb-1">
									Direct-to-S3 Presigned Upload Architecture (Zero Node.js I/O Bottleneck)
								</h4>
								<p className="text-xs text-slate-700 dark:text-slate-300">
									Traditional apps route multi-megabyte file uploads through their web server, consuming memory and choking the event loop. Flux solves this with <strong>AWS SDK v3 S3 Presigned URLs</strong>:
								</p>
							</div>

							<div className="space-y-2">
								{[
									{ step: "1", title: "Client requests signature", desc: "POST /api/tickets/:taskId/attachments/presigned-url with fileName and contentType." },
									{ step: "2", title: "Server generates presigned PUT URL", desc: "Node.js uses @aws-sdk/s3-request-presigner to generate a time-limited (10 min) signed URL." },
									{ step: "3", title: "Direct Browser ➔ AWS S3 Upload", desc: "Browser PUTs binary stream directly into the S3 bucket with CORS authentication." },
									{ step: "4", title: "Atomic Record in PostgreSQL", desc: "Once S3 responds 200 OK, client records fileKey and URL in PostgreSQL metadata table." },
								].map((s) => (
									<div key={s.step} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
										<span className="h-6 w-6 rounded-full bg-teal-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
											{s.step}
										</span>
										<div>
											<strong className="text-slate-900 dark:text-slate-100">{s.title}:</strong>{" "}
											<span className="text-slate-600 dark:text-slate-400">{s.desc}</span>
										</div>
									</div>
								))}
							</div>

							<div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300">
								<code>AWS Stack: Amazon RDS (PostgreSQL 16 Multi-AZ) + AWS S3 (Bucket CORS) + AWS ECS Fargate + AWS CloudWatch Telemetry</code>
							</div>
						</div>
					)}

					{activeTab === "polyglot" && (
						<div className="space-y-4">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div className="p-4 rounded-2xl bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-900/40">
									<h4 className="font-bold text-indigo-900 dark:text-indigo-300 text-sm mb-2 flex items-center gap-1.5">
										<Database className="h-4 w-4 text-indigo-600" />
										PostgreSQL 17 (Relational & ACID Tier)
									</h4>
									<ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
										<li>• <strong>Tables:</strong> Users, Projects, Tasks, Sprints, Subtasks, Dependencies, WIP Limits, Attachments.</li>
										<li>• <strong>Guarantees:</strong> Foreign key constraints, ON DELETE CASCADE, unique index integrity, and ACID transactional sprint rollovers.</li>
									</ul>
								</div>

								<div className="p-4 rounded-2xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40">
									<h4 className="font-bold text-emerald-900 dark:text-emerald-300 text-sm mb-2 flex items-center gap-1.5">
										<Layers className="h-4 w-4 text-emerald-600" />
										MongoDB 7 (Event Sourcing & Audit Stream)
									</h4>
									<ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
										<li>• <strong>Collections:</strong> ActivityLogs (user actions, time-travel history, ticket state changes, mentions).</li>
										<li>• <strong>Advantage:</strong> Schema-less flexibility for variable metadata payloads without table migrations.</li>
									</ul>
								</div>
							</div>
						</div>
					)}

					{activeTab === "differentiators" && (
						<div className="space-y-3">
							{[
								{ title: "⚡ High-Velocity Developer Ergonomics vs Jira", desc: "Zero bloated popups. Instant keyboard navigation (Cmd+K), sub-50ms optimistic board drag-and-drop, and clean Linear-style UI." },
								{ title: "🔮 Predictive Sprint Rollover Intelligence", desc: "Unlike static Jira burndowns, Flux continuously calculates end-of-sprint completion probability based on dynamic developer velocity." },
								{ title: "🔗 Git-Native Issue Triggers", desc: "Developers can transition task states and link PRs directly from Git commit messages (e.g. [FLX-42] fixes issue status:done)." },
								{ title: "☁️ Zero-Cost Cloud Deployment Ready", desc: "Infrastructure as Code (Terraform) scripts and multi-container Docker Compose definitions for ₹0 / cost-effective AWS hosting." },
							].map((item, idx) => (
								<div key={idx} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
									<h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs mb-1 flex items-center gap-2">
										<CheckCircle2 className="h-4 w-4 text-teal-600" />
										{item.title}
									</h4>
									<p className="text-slate-600 dark:text-slate-400 text-xs pl-6">
										{item.desc}
									</p>
								</div>
							))}
						</div>
					)}
				</div>

				{/* Footer */}
				<div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between text-xs">
					<span className="text-slate-400">
						Flux Architecture v2.1 • Polyglot + Cloud Native
					</span>
					<button
						onClick={() => setIsOpen(false)}
						className="px-4 py-1.5 rounded-xl bg-teal-600 text-white font-bold hover:bg-teal-700 transition-colors"
					>
						Close Blueprint
					</button>
				</div>
			</div>
		</div>
	);
}
