import {
	LayoutGrid,
	Users,
	Activity,
	PanelRight,
	MessageSquare,
	GripVertical,
	Check,
} from "lucide-react";
import BoardPreview from "../components/ui/BoardPreview";

function WorkspaceSection() {
	return (
		<section
			id="workflow"
			className="scroll-mt-24 py-24 sm:py-32 bg-slate-900 relative overflow-hidden"
		>
			<div className="absolute inset-0 dot-grid opacity-[0.06]" />

			<div className="absolute top-20 left-1/2 -translate-x-1/2 h-[300px] w-[600px] bg-teal-500/10 blur-[120px] rounded-full pointer-events-none" />

			<div className="relative max-w-6xl mx-auto px-5 sm:px-8">
				<div className="max-w-xl">
					<span className="mono inline-flex items-center gap-2 text-[11px] font-medium tracking-wide text-teal-400">
						<span className="relative flex h-1.5 w-1.5">
							<span className="pulse-dot absolute inline-flex h-1.5 w-1.5 rounded-full bg-teal-400" />
							<span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-teal-500" />
						</span>
						THE WHOLE WORKSPACE
					</span>
					<h2 className="display mt-3 text-3xl sm:text-4xl font-semibold text-white tracking-tight">
						One screen. Sidebar, board, and detail, all in sync.
					</h2>
					<p className="onest mt-4 text-slate-400 leading-relaxed">
						No modals stacked on modals. Open a ticket and the panel slides in
						beside the board you were just looking at.
					</p>
				</div>

				<div className="mt-14 sm:mt-18 max-w-5xl mx-auto">
					<BoardPreview />
				</div>
			</div>
		</section>
	);
}

export default WorkspaceSection;
