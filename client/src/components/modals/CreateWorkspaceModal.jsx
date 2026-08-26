import React, { useState, useEffect } from "react";
import { X, Rocket, Loader2 } from "lucide-react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { FOCUS_RING } from "../../data/constants";

export default function CreateWorkspaceModal({ isOpen, onClose }) {
	const [workspaceName, setWorkspaceName] = useState("");
	const [description, setDescription] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);

	const createWorkspace = useWorkspaceStore((state) => state.createWorkspace);

	useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (e) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isOpen, onClose]);

	if (!isOpen) return null;

	async function handleSubmit(e) {
		e.preventDefault();
		if (!workspaceName.trim() || isSubmitting) return;
		setIsSubmitting(true);
		try {
			const result = await createWorkspace({ workspaceName, description });
			if (result) {
				setWorkspaceName("");
				setDescription("");
				onClose();
			}
		} finally {
			setIsSubmitting(false);
		}
	}

	return (
		<div
			className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4 backdrop-blur-sm"
			onClick={onClose}
		>
			<form
				onClick={(e) => e.stopPropagation()}
				onSubmit={handleSubmit}
				className="card-enter w-full max-w-md overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xl transition-colors duration-200"
			>
				<div className="h-1.5 bg-gradient-to-r from-teal-500 to-emerald-500" />

				<div className="p-6">
					<div className="mb-6 flex items-center justify-between">
						<div className="flex items-center gap-3">
							<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 dark:bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/20">
								<Rocket className="h-5 w-5" />
							</div>
							<div>
								<h3 className="display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
									Create workspace
								</h3>
								<p className="text-xs text-slate-500 dark:text-slate-400">
									Set up a new collaborative project space
								</p>
							</div>
						</div>
						<button
							type="button"
							onClick={onClose}
							aria-label="Close"
							className={`rounded-lg p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${FOCUS_RING}`}
						>
							<X className="h-5 w-5" />
						</button>
					</div>

					<div className="space-y-4">
						<div>
							<label className="onest mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
								Workspace name <span className="text-rose-500">*</span>
							</label>
							<input
								value={workspaceName}
								onChange={(e) => setWorkspaceName(e.target.value)}
								autoFocus
								required
								placeholder="e.g. Core Platform Engine"
								className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all duration-200 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-teal-100 dark:focus:ring-teal-950"
							/>
						</div>
						<div>
							<label className="onest mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
								Description{" "}
								<span className="font-normal normal-case text-slate-400 dark:text-slate-500">
									(optional)
								</span>
							</label>
							<textarea
								value={description}
								onChange={(e) => setDescription(e.target.value)}
								rows={2}
								placeholder="What is this workspace for?"
								className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-all duration-200 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-teal-100 dark:focus:ring-teal-950"
							/>
						</div>
					</div>

					<div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
						<button
							type="button"
							onClick={onClose}
							className={`onest rounded-xl px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${FOCUS_RING}`}
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={isSubmitting || !workspaceName.trim()}
							className={`onest flex items-center gap-2 rounded-xl bg-teal-500 hover:bg-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500 px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors duration-150 ${FOCUS_RING} ${
								isSubmitting || !workspaceName.trim() ? "opacity-60 cursor-not-allowed" : ""
							}`}
						>
							{isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
							{isSubmitting ? "Creating..." : "Create workspace"}
						</button>
					</div>
				</div>
			</form>
		</div>
	);
}
