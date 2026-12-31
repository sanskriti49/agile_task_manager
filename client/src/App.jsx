import { Component, lazy, Suspense } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Tooltip } from "radix-ui";
import { Toaster } from "sonner";
import { queryClient } from "./lib/queries";
import { useThemeStore } from "./store/useThemeStore";
import { Button, Empty } from "./ui/controls";


const KeepPage = lazy(() => import("./pages/KeepPage"));
const LandingPage = lazy(() => import("./pages/LandingPage"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const JoinPage = lazy(() => import("./pages/JoinPage"));
const AppLayout = lazy(() => import("./shell/AppLayout"));
const MyIssuesPage = lazy(() => import("./pages/MyIssuesPage"));
const InboxPage = lazy(() => import("./pages/InboxPage"));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage"));
const BoardPage = lazy(() => import("./pages/BoardPage"));
const BacklogPage = lazy(() => import("./pages/BacklogPage"));
const StandupPage = lazy(() => import("./pages/StandupPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

/** Addresses from before the redesign, so old bookmarks still land. */
const Moved = ({ to }) => <Navigate to={`/p/${useParams().id}/${to}`} replace />;

/** Remount on a project change so no selection or draft carries over. */
const PerProject = ({ children: Page }) => <Page key={useParams().id} />;

class ErrorBoundary extends Component {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		if (!this.state.failed) return this.props.children;
		return (
			<Empty title="Something broke on this page" action={<Button onClick={() => window.location.reload()}>Reload</Button>}>
				Your saved work is safe. Reloading usually fixes it.
			</Empty>
		);
	}
}

export default function App() {
	const theme = useThemeStore((s) => s.theme);
	return (
		<ErrorBoundary>
			<QueryClientProvider client={queryClient}>
				<Tooltip.Provider delayDuration={350}>
					<BrowserRouter>
						<Suspense fallback={null}>
							<Routes>
								<Route path="/" element={<LandingPage />} />
								<Route path="/login" element={<AuthPage key="login" mode="login" />} />
								<Route path="/signup" element={<AuthPage key="signup" mode="signup" />} />
								<Route path="/terms" element={<LegalPage page="terms" />} />
								<Route path="/privacy" element={<LegalPage page="privacy" />} />
								<Route path="/keep" element={<KeepPage />} />
								<Route path="/join/:token" element={<JoinPage />} />

								<Route element={<AppLayout />}>
									<Route path="/my-issues" element={<MyIssuesPage />} />
									<Route path="/inbox" element={<InboxPage />} />
									<Route path="/projects" element={<ProjectsPage />} />
									<Route path="/p/:id" element={<Navigate to="board" replace />} />
									<Route path="/p/:id/board" element={<PerProject>{BoardPage}</PerProject>} />
									<Route path="/p/:id/backlog" element={<PerProject>{BacklogPage}</PerProject>} />
									<Route path="/p/:id/standup" element={<PerProject>{StandupPage}</PerProject>} />
									<Route path="/p/:id/reports" element={<PerProject>{ReportsPage}</PerProject>} />
									<Route path="/p/:id/settings" element={<PerProject>{SettingsPage}</PerProject>} />
								</Route>

								<Route path="/dashboard" element={<Navigate to="/projects" replace />} />
								<Route path="/my-work" element={<Navigate to="/my-issues" replace />} />
								<Route path="/workspace/:id" element={<Moved to="board" />} />
								<Route path="/workspace/:id/dashboard" element={<Moved to="reports" />} />
								<Route path="/workspace/:id/sprints" element={<Moved to="backlog" />} />
								<Route path="/workspace/:id/settings" element={<Moved to="settings" />} />
								<Route
									path="*"
									element={
										<Empty title="There's no page here" action={<Link to="/" className="text-accent underline">Go to Flux</Link>}>
											The address may be mistyped or out of date.
										</Empty>
									}
								/>
							</Routes>
						</Suspense>
						<Toaster theme={theme} position="bottom-left" />
					</BrowserRouter>
				</Tooltip.Provider>
			</QueryClientProvider>
		</ErrorBoundary>
	);
}
