import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Dialog as RDialog } from "radix-ui";
import Sidebar from "./Sidebar";
import CommandPalette from "./CommandPalette";
import CreateIssueDialog from "./CreateIssueDialog";
import NewProjectDialog from "./NewProjectDialog";
import InviteDialog from "./InviteDialog";
import ShortcutsDialog from "./ShortcutsDialog";
import IssuePanel from "../issue/IssuePanel";
import { useHotkeys, useProjectId } from "../lib/hooks";
import { useLive } from "../lib/live";
import { useAuthStore } from "../store/useAuthStore";
import { useUiStore } from "../store/useUiStore";

export default function AppLayout() {
	const token = useAuthStore((s) => s.token);
	const location = useLocation();
	const navigate = useNavigate();
	const projectId = useProjectId();
	const online = useLive(projectId);
	const { drawer, setDrawer, openCreate, setPalette, setShortcuts } = useUiStore();

	useEffect(() => {
		setDrawer(false);
	}, [location.pathname, setDrawer]);

	useEffect(() => {
		const onKey = (e) => {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setPalette(!useUiStore.getState().palette);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [setPalette]);

	const go = (page) => () => (projectId ? navigate(`/p/${projectId}/${page}`) : false);
	useHotkeys({
		c: () => openCreate(),
		"?": () => setShortcuts(true),
		b: go("board"),
		p: go("backlog"),
		s: go("standup"),
		r: go("reports"),
		m: () => navigate("/my-issues"),
		n: () => navigate("/inbox"),
	});

	if (!token) {
		return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
	}

	return (
		<div className="flex h-dvh overflow-hidden">
			<div className="hidden lg:block">
				<Sidebar projectId={projectId} online={online} />
			</div>
			<RDialog.Root open={drawer} onOpenChange={setDrawer}>
				<RDialog.Portal>
					<RDialog.Overlay className="fixed inset-0 z-40 bg-black/40 lg:hidden" />
					<RDialog.Content aria-describedby="" className="fixed inset-y-0 left-0 z-40 outline-none lg:hidden">
						<RDialog.Title className="sr-only">Menu</RDialog.Title>
						<Sidebar projectId={projectId} online={online} />
					</RDialog.Content>
				</RDialog.Portal>
			</RDialog.Root>

			<main className="flex min-w-0 flex-1 flex-col">
				<Outlet />
			</main>
			<IssuePanel />

			<CommandPalette />
			<CreateIssueDialog />
			<NewProjectDialog />
			<InviteDialog />
			<ShortcutsDialog />
		</div>
	);
}
