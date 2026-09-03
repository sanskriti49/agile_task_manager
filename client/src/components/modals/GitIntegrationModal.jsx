import React, { useState } from "react";
import {
	X,
	GitBranch,
	GitCommit,
	Copy,
	Check,
	Webhook,
	Terminal,
	Play,
	Sparkles,
	Code2,
	CheckCircle2,
	GitPullRequest,
} from "lucide-react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { toast } from "sonner";

export default function GitIntegrationModal() {
	const isOpen = useWorkspaceStore((state) => state.isGitModalOpen);
	const setIsOpen = useWorkspaceStore((state) => state.setIsGitModalOpen);
	const selectedTicket = useWorkspaceStore((state) => state.selectedTicket);

	const [activeTab, setActiveTab] = useState("branch");
	const [copiedKey, setCopiedKey] = useState(null);
	const [simulating, setSimulating] = useState(false);

	React.useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (e) => {
			if (e.key === "Escape") setIsOpen(false);
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isOpen, setIsOpen]);

	if (!isOpen) return null;

	const taskKey = selectedTicket?.task_key || "FLX-101";
	const rawTitle = selectedTicket?.title || "update-auth-flow";
	const slug = rawTitle.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").slice(0, 25);
	
	const branchName = `feat/${taskKey.toLowerCase()}-${slug}`;
	const commitMsg = `git commit -m "[${taskKey}] ${rawTitle.slice(0, 30)} status:done"`;
	const webhookUrl = `${window.location.origin}/api/webhooks/git`;

	const handleCopy = (text, key) => {
		navigator.clipboard.writeText(text);
		setCopiedKey(key);
		toast.success("Copied to clipboard");
		setTimeout(() => setCopiedKey(null), 2000);
	};

	const handleQuickSimulate = async () => {
		if (!selectedTicket) {
			toast.error("Open a task drawer on the Kanban board to test live commit linking");
			return;
		}
		setSimulating(true);
		try {
			await useWorkspaceStore.getState().simulateGitCommit(selectedTicket.id, {
				commitHash: Math.random().toString(16).substring(2, 9),
				commitMessage: `[${taskKey}] ${rawTitle} status:${selectedTicket.status === 'done' ? 'in_progress' : 'done'}`,
				authorName: "Developer",
				branch: branchName,
			});
			toast.success(`Linked Git commit to ${taskKey}`);
		} catch (err) {
			toast.error("Failed to simulate push");
		} finally {
			setSimulating(false);
		}
	};

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md work-sans animate-in fade-in duration-200">
			<div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
				
				{/* Top Header */}
				<div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
					<div className="flex items-center gap-3">
						<div className="h-9 w-9 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20">
							<GitBranch className="h-4 w-4" />
						</div>
						<div>
							<h2 className="display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
								GitHub & Git Workflows
								<span className="px-2 py-0.5 text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 rounded-full border border-indigo-200 dark:border-indigo-800">
									Automation
								</span>
							</h2>
							<p className="text-xs text-slate-500 dark:text-slate-400">
								Link issues, sync branches, and automate task status via Git
							</p>
						</div>
					</div>
					<button
						onClick={() => setIsOpen(false)}
						className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
					>
						<X className="h-4 w-4" />
					</button>
				</div>

				{/* Tabs Navigation */}
				<div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-100 dark:border-slate-800 text-xs">
					{[
						{ id: "branch", label: "Branch Name", icon: GitBranch },
						{ id: "commit", label: "Commit Syntax", icon: GitCommit },
						{ id: "webhook", label: "Webhook Setup", icon: Webhook },
					].map((tab) => {
						const Icon = tab.icon;
						const isActive = activeTab === tab.id;
						return (
							<button
								key={tab.id}
								onClick={() => setActiveTab(tab.id)}
								className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-all ${
									isActive
										? "border-indigo-500 text-indigo-600 dark:text-indigo-400"
										: "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
								}`}
							>
								<Icon className="h-3.5 w-3.5" />
								<span>{tab.label}</span>
							</button>
						);
					})}
				</div>

				{/* Tab Contents */}
				<div className="p-6 space-y-4 text-xs">
					{activeTab === "branch" && (
						<div className="space-y-3">
							<div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
								<span className="font-semibold text-xs">Git Branch Convention</span>
								<span className="text-[11px] text-slate-400">Auto-generated for {taskKey}</span>
							</div>

							<div className="relative group p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono border border-slate-800 flex items-center justify-between">
								<span className="text-indigo-400 truncate pr-4 text-xs">
									{branchName}
								</span>
								<button
									onClick={() => handleCopy(branchName, "branch")}
									className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans text-xs transition-colors shrink-0"
								>
									{copiedKey === "branch" ? (
										<Check className="h-3.5 w-3.5 text-emerald-400" />
									) : (
										<Copy className="h-3.5 w-3.5" />
									)}
									<span>{copiedKey === "branch" ? "Copied" : "Copy"}</span>
								</button>
							</div>

							<p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
								Naming branches with <code className="text-indigo-500 font-semibold">{taskKey}</code> automatically references this issue in activity feeds when opening Pull Requests.
							</p>
						</div>
					)}

					{activeTab === "commit" && (
						<div className="space-y-3">
							<div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
								<span className="font-semibold text-xs">Commit Message with Auto-Status Trigger</span>
								<span className="text-[11px] text-emerald-500 font-semibold">Auto-Transitions Issue</span>
							</div>

							<div className="relative group p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono border border-slate-800 flex items-center justify-between">
								<span className="text-emerald-400 truncate pr-4 text-xs">
									{commitMsg}
								</span>
								<button
									onClick={() => handleCopy(commitMsg, "commit")}
									className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans text-xs transition-colors shrink-0"
								>
									{copiedKey === "commit" ? (
										<Check className="h-3.5 w-3.5 text-emerald-400" />
									) : (
										<Copy className="h-3.5 w-3.5" />
									)}
									<span>{copiedKey === "commit" ? "Copied" : "Copy"}</span>
								</button>
							</div>

							<div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
								<p><strong>Supported Triggers:</strong></p>
								<p>• <code className="text-emerald-500 font-mono">[FLX-101] fixes issue status:done</code> ➔ moves task to <strong>Done</strong></p>
								<p>• <code className="text-amber-500 font-mono">[FLX-101] work in progress status:in_progress</code> ➔ moves task to <strong>In Progress</strong></p>
							</div>
						</div>
					)}

					{activeTab === "webhook" && (
						<div className="space-y-3">
							<div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
								<span className="font-semibold text-xs">GitHub Webhook URL</span>
								<span className="text-[11px] text-slate-400">Repository Settings ➔ Webhooks</span>
							</div>

							<div className="relative group p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono border border-slate-800 flex items-center justify-between">
								<span className="text-slate-300 truncate pr-4 text-xs">
									{webhookUrl}
								</span>
								<button
									onClick={() => handleCopy(webhookUrl, "webhook")}
									className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans text-xs transition-colors shrink-0"
								>
									{copiedKey === "webhook" ? (
										<Check className="h-3.5 w-3.5 text-emerald-400" />
									) : (
										<Copy className="h-3.5 w-3.5" />
									)}
									<span>{copiedKey === "webhook" ? "Copied" : "Copy"}</span>
								</button>
							</div>

							<p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
								Paste this payload URL in your GitHub repo settings to listen for real-time <code className="text-slate-700 dark:text-slate-300 font-mono">push</code> events.
							</p>
						</div>
					)}

					{/* Live Simulator Test Footer */}
					{selectedTicket && (
						<div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
							<div className="truncate max-w-[280px]">
								<span className="text-[11px] text-slate-400 block font-sans">Active Task</span>
								<span className="font-semibold text-slate-800 dark:text-slate-200 truncate block text-xs">
									{taskKey}: {selectedTicket.title}
								</span>
							</div>

							<button
								onClick={handleQuickSimulate}
								disabled={simulating}
								className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs disabled:opacity-50 transition-colors shadow-xs"
							>
								<Play className="h-3.5 w-3.5 fill-current" />
								<span>{simulating ? "Linking..." : "Simulate Push"}</span>
							</button>
						</div>
					)}
				</div>

				{/* Bottom Bar */}
				<div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex justify-end">
					<button
						onClick={() => setIsOpen(false)}
						className="px-4 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
					>
						Close
					</button>
				</div>

			</div>
		</div>
	);
}
