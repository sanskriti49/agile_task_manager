import React, { useState } from "react";
import {
	X,
	GitBranch,
	GitCommit,
	Copy,
	Check,
	Terminal,
	Webhook,
	ExternalLink,
	Play,
} from "lucide-react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { toast } from "sonner";

export default function GitIntegrationModal() {
	const isOpen = useWorkspaceStore((state) => state.isGitModalOpen);
	const setIsOpen = useWorkspaceStore((state) => state.setIsGitModalOpen);
	const currentWorkspace = useWorkspaceStore((state) => state.currentWorkspace);
	const selectedTicket = useWorkspaceStore((state) => state.selectedTicket);

	const [copiedKey, setCopiedKey] = useState(null);
	const [simulating, setSimulating] = useState(false);

	if (!isOpen) return null;

	const taskKey = selectedTicket?.task_key || "FLX-101";
	const sampleBranch = `feat/${taskKey.toLowerCase()}-${(selectedTicket?.title || "update-auth-flow").toLowerCase().replace(/[^a-z0-9]/g, "-").slice(0, 25)}`;
	const sampleCommit = `git commit -m "[${taskKey}] Implement secure token refresh status:done"`;

	const handleCopy = (text, key) => {
		navigator.clipboard.writeText(text);
		setCopiedKey(key);
		toast.success("Copied to clipboard");
		setTimeout(() => setCopiedKey(null), 2000);
	};

	const handleQuickSimulate = async () => {
		if (!selectedTicket) {
			toast.error("Please open or select a task first from the Kanban board");
			return;
		}
		setSimulating(true);
		try {
			await useWorkspaceStore.getState().simulateGitCommit(selectedTicket.id, {
				commitHash: Math.random().toString(16).substring(2, 9),
				commitMessage: `[${taskKey}] Fix validation and link commits status:${selectedTicket.status === 'done' ? 'in_progress' : 'done'}`,
				authorName: "Git Contributor",
				branch: "main",
			});
			toast.success(`Simulated Git commit for ${taskKey}`);
		} catch (err) {
			toast.error("Failed to simulate push");
		} finally {
			setSimulating(false);
		}
	};

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-mono-ui animate-in fade-in duration-200">
			<div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
				{/* Header */}
				<div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
					<div className="flex items-center gap-3">
						<div className="h-10 w-10 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
							<GitBranch className="h-5 w-5" />
						</div>
						<div>
							<h2 className="display text-base font-bold text-slate-900 dark:text-slate-100">
								Git & CI/CD Workflow Automation
							</h2>
							<p className="text-xs text-slate-400">
								Auto-link commits, branches, and auto-transition issues via Git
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

				{/* Content */}
				<div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-600 dark:text-slate-300">
					{/* 1. Branch Naming */}
					<div className="space-y-2">
						<label className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center justify-between">
							<span>1. Recommended Git Branch Name</span>
							<span className="text-[10px] text-indigo-600 dark:text-indigo-400">Standard GitFlow</span>
						</label>
						<div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
							<code className="text-indigo-600 dark:text-indigo-300 font-bold truncate">
								{sampleBranch}
							</code>
							<button
								onClick={() => handleCopy(sampleBranch, "branch")}
								className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold shadow-xs hover:bg-slate-50 transition-colors ml-2 shrink-0"
							>
								{copiedKey === "branch" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
								<span>Copy</span>
							</button>
						</div>
					</div>

					{/* 2. Commit Message Trigger */}
					<div className="space-y-2">
						<label className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center justify-between">
							<span>2. Smart Commit Message (With Status Automation)</span>
							<span className="text-[10px] text-emerald-600 dark:text-emerald-400">Auto-Transitions Issue</span>
						</label>
						<div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
							<code className="text-emerald-600 dark:text-emerald-400 font-bold truncate text-[11px]">
								{sampleCommit}
							</code>
							<button
								onClick={() => handleCopy(sampleCommit, "commit")}
								className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold shadow-xs hover:bg-slate-50 transition-colors ml-2 shrink-0"
							>
								{copiedKey === "commit" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
								<span>Copy</span>
							</button>
						</div>
					</div>

					{/* 3. GitHub Webhook Setup */}
					<div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-900/40 space-y-2">
						<div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold">
							<Webhook className="h-4 w-4" />
							<span>GitHub / GitLab Webhook Endpoint</span>
						</div>
						<p className="text-[11px] text-slate-600 dark:text-slate-400">
							Add this webhook URL to your GitHub Repository Settings ➔ Webhooks to automatically sync git push events with Flux issues:
						</p>
						<div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
							<code className="text-[11px] text-slate-800 dark:text-slate-200 truncate">
								{window.location.origin}/api/webhooks/git
							</code>
							<button
								onClick={() => handleCopy(`${window.location.origin}/api/webhooks/git`, "webhook")}
								className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-2"
							>
								{copiedKey === "webhook" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
							</button>
						</div>
					</div>

					{/* 4. Interactive Simulator */}
					{selectedTicket && (
						<div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
							<div>
								<p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
									Active Task: {selectedTicket.task_key || "Task"} ({selectedTicket.title})
								</p>
								<p className="text-[11px] text-slate-400">
									Click below to trigger a live simulated Git push event for demoing
								</p>
							</div>
							<button
								onClick={handleQuickSimulate}
								disabled={simulating}
								className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs disabled:opacity-50 transition-colors shadow-xs"
							>
								<Play className="h-3.5 w-3.5" />
								<span>{simulating ? "Pushing..." : "Simulate Git Push"}</span>
							</button>
						</div>
					)}
				</div>

				{/* Footer */}
				<div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-end">
					<button
						onClick={() => setIsOpen(false)}
						className="px-4 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
					>
						Close
					</button>
				</div>
			</div>
		</div>
	);
}
