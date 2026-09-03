import React, { useRef, useEffect } from "react";
import { useLocation, useOutlet } from "react-router-dom";
import gsap from "gsap";
import Sidebar from "../components/layout/Sidebar";
import ActivityDrawer from "../components/drawers/ActivityDrawer";
import TicketDetailPanel from "../components/drawers/TicketDetailPanel";
import CreateWorkspaceModal from "../components/modals/CreateWorkspaceModal";
import NewTicketModal from "../components/modals/NewTicketModal";
import CommandPalette from "../components/common/CommandPalette";
import ShortcutsModal from "../components/common/ShortcutsModal";
import SystemArchitectureModal from "../components/modals/SystemArchitectureModal";
import GitIntegrationModal from "../components/modals/GitIntegrationModal";
import { useWorkspaceStore } from "../store/useWorkspaceStore";
import { useThemeStore } from "../store/useThemeStore";

export default function MainLayout() {
	const location = useLocation();
	const outlet = useOutlet();
	const pageRef = useRef(null);
	const isFirstRender = useRef(true);

	const initTheme = useThemeStore((state) => state.initTheme);

	const activityLogs = useWorkspaceStore((state) => state.activityLogs);
	const activityOpen = useWorkspaceStore((state) => state.activityOpen);
	const setActivityOpen = useWorkspaceStore((state) => state.setActivityOpen);
	const selectedTicket = useWorkspaceStore((state) => state.selectedTicket);
	const setSelectedTicket = useWorkspaceStore((state) => state.setSelectedTicket);

	const isCreateWorkspaceModalOpen = useWorkspaceStore(
		(state) => state.isCreateWorkspaceModalOpen,
	);
	const setIsCreateWorkspaceModalOpen = useWorkspaceStore(
		(state) => state.setIsCreateWorkspaceModalOpen,
	);

	useEffect(() => {
		initTheme();
	}, [initTheme]);

	useEffect(() => {
		const handleKeyDown = (e) => {
			if (e.key === "Escape") {
				const store = useWorkspaceStore.getState();
				if (store.isCommandPaletteOpen) store.setIsCommandPaletteOpen(false);
				else if (store.isShortcutsOpen) store.setIsShortcutsOpen(false);
				else if (store.isGitModalOpen) store.setIsGitModalOpen(false);
				else if (store.isArchitectureModalOpen) store.setIsArchitectureModalOpen(false);
				else if (store.isCreateWorkspaceModalOpen) store.setIsCreateWorkspaceModalOpen(false);
				else if (store.isCreateSprintModalOpen) store.setIsCreateSprintModalOpen(false);
				else if (store.isWipLimitModalOpen) store.setIsWipLimitModalOpen(false);
				else if (store.isTimeTravelOpen) store.setIsTimeTravelOpen(false);
				else if (store.isAiDecomposeOpen) store.setIsAiDecomposeOpen(false);
				else if (store.newTicketCol !== null) store.setNewTicketCol(null);
				else if (store.selectedTicket) store.setSelectedTicket(null);
				else if (store.activityOpen) store.setActivityOpen(false);
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, []);

	useEffect(() => {
		if (isFirstRender.current) {
			isFirstRender.current = false;
			return;
		}

		if (pageRef.current) {
			gsap.fromTo(
				pageRef.current,
				{ opacity: 0 },
				{
					opacity: 1,
					duration: 0.2,
					ease: "power2.out",
					clearProps: "all",
				},
			);
		}
	}, [location.pathname]);

	return (
		<div className="h-[100dvh] w-full flex overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-0">
			<Sidebar />
			<div className="flex-1 flex flex-col min-w-0 min-h-0 relative overflow-y-auto overflow-x-hidden">
				<div
					ref={pageRef}
					key={location.pathname}
					className="flex-1 flex flex-col min-w-0 min-h-0"
				>
					{outlet}
				</div>
			</div>

			<ActivityDrawer
				activity={activityLogs}
				activityOpen={activityOpen}
				setActivityOpen={setActivityOpen}
			/>
			<TicketDetailPanel />

			<CreateWorkspaceModal
				isOpen={isCreateWorkspaceModalOpen}
				onClose={() => setIsCreateWorkspaceModalOpen(false)}
			/>
			<NewTicketModal />
			<CommandPalette />
			<ShortcutsModal />
			<SystemArchitectureModal />
			<GitIntegrationModal />

			{(activityOpen || selectedTicket) && (
				<div
					className="fixed inset-0 bg-slate-900/30 dark:bg-slate-950/60 z-40 transition-opacity duration-300 backdrop-blur-xs"
					onClick={() => {
						setActivityOpen(false);
						setSelectedTicket(null);
					}}
				/>
			)}
		</div>
	);
}
