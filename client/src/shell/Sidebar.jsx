import { NavLink, Link, useNavigate } from "react-router-dom";
import {
	ChartNoAxesColumn,
	Check,
	ChevronsUpDown,
	CircleUserRound,
	Inbox,
	Keyboard,
	LayoutList,
	LogOut,
	MessagesSquare,
	Monitor,
	Moon,
	Plus,
	Search,
	Settings,
	SquareKanban,
	Sun,
	UserPlus,
} from "lucide-react";
import Logo from "../ui/Logo";
import Avatar, { AvatarStack } from "../ui/Avatar";
import { Kbd, Menu, MenuItem, MenuLabel, MenuSeparator } from "../ui/controls";
import { MOD } from "../lib/platform";
import { queryClient, useNotifications, useProjects } from "../lib/queries";
import { canEdit, canManage } from "../lib/issues";
import { useAuthStore } from "../store/useAuthStore";
import { useThemeStore } from "../store/useThemeStore";
import { useUiStore } from "../store/useUiStore";

function Item({ to, icon: Icon, children, count }) {
	return (
		<NavLink
			to={to}
			className={({ isActive }) =>
				`flex h-8 items-center gap-2.5 rounded-md px-2 pointer-coarse:h-10 ${
					isActive ? "bg-hover font-semibold text-ink" : "text-mid hover:bg-hover hover:text-ink"
				}`
			}
		>
			<Icon size={16} strokeWidth={1.9} aria-hidden="true" />
			<span className="flex-1">{children}</span>
			{count > 0 && (
				<span className="rounded-full bg-accent px-1.5 text-[11px] font-semibold leading-[18px] text-on-accent">{count}</span>
			)}
		</NavLink>
	);
}

const THEMES = [
	["system", "Match system", Monitor],
	["light", "Light", Sun],
	["dark", "Dark", Moon],
];

export default function Sidebar({ projectId, online }) {
	const navigate = useNavigate();
	const { data: projects = [] } = useProjects();
	const { data: inbox } = useNotifications();
	const { user, logout } = useAuthStore();
	const { theme, setTheme } = useThemeStore();
	const { openCreate, setPalette, setShortcuts, setNewProject, setInvite } = useUiStore();
	const project = projects.find((p) => p.id === projectId);

	const signOut = () => {
		logout();
		queryClient.clear();
		navigate("/login");
	};

	return (
		<nav aria-label="Main" className="flex h-full w-60 flex-col gap-4 border-r border-line bg-side p-3">
			<div className="flex items-center justify-between px-1 pt-0.5">
				<Link to="/my-issues" className="rounded-md">
					<Logo />
				</Link>
				<button
					type="button"
					// Issues need a project to live in, so that comes first.
					onClick={() => (projects.length ? openCreate() : setNewProject(true))}
					disabled={project && !canEdit(project.role)}
					title={project && !canEdit(project.role) ? "You have view-only access to this project" : undefined}
					className="flex h-7 items-center gap-1 rounded-md bg-accent pl-1.5 pr-2.5 text-[13px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-40 pointer-coarse:h-9"
				>
					<Plus size={15} strokeWidth={2.4} /> New issue
				</button>
			</div>

			<button
				type="button"
				onClick={() => setPalette(true)}
				className="flex h-8 items-center gap-2 rounded-md border border-line-strong bg-page px-2 text-left text-faint hover:text-mid pointer-coarse:h-10"
			>
				<Search size={15} aria-hidden="true" />
				<span className="flex-1">Search or jump to</span>
				<Kbd>{MOD} K</Kbd>
			</button>

			<div className="space-y-0.5">
				<Item to="/my-issues" icon={CircleUserRound}>
					My issues
				</Item>
				<Item to="/inbox" icon={Inbox} count={inbox?.unreadCount}>
					Inbox
				</Item>
			</div>

			<div className="space-y-0.5">
				<Menu
					align="start"
					width="w-56"
					trigger={
						<button
							type="button"
							className="mb-1 flex h-9 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-hover pointer-coarse:h-11"
						>
							<span className="min-w-0 flex-1 truncate font-semibold">{project?.name || "Projects"}</span>
							{project && <span className="text-xs text-faint">{project.key}</span>}
							<ChevronsUpDown size={14} className="shrink-0 text-faint" aria-label="Switch project" />
						</button>
					}
				>
					{projects.map((p) => (
						<MenuItem key={p.id} onSelect={() => navigate(`/p/${p.id}/board`)}>
							<span className="min-w-0 flex-1 truncate">{p.name}</span>
							{p.id === projectId ? <Check size={14} className="text-accent" /> : <span className="text-xs text-faint">{p.key}</span>}
						</MenuItem>
					))}
					{projects.length > 0 && <MenuSeparator />}
					<MenuItem onSelect={() => navigate("/projects")}>All projects</MenuItem>
					<MenuItem icon={<Plus />} onSelect={() => setNewProject(true)}>
						New project
					</MenuItem>
				</Menu>

				{projectId ? (
					<>
						<Item to={`/p/${projectId}/board`} icon={SquareKanban}>
							Board
						</Item>
						<Item to={`/p/${projectId}/backlog`} icon={LayoutList}>
							Backlog
						</Item>
						<Item to={`/p/${projectId}/standup`} icon={MessagesSquare}>
							Standup
						</Item>
						<Item to={`/p/${projectId}/reports`} icon={ChartNoAxesColumn}>
							Reports
						</Item>
						<Item to={`/p/${projectId}/settings`} icon={Settings}>
							Settings
						</Item>
						{canManage(project?.role) && (
							<button
								type="button"
								onClick={() => setInvite(projectId)}
								className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-mid hover:bg-hover hover:text-ink pointer-coarse:h-10"
							>
								<UserPlus size={16} strokeWidth={1.9} aria-hidden="true" /> Invite people
							</button>
						)}
					</>
				) : (
					projects.slice(0, 6).map((p) => (
						<Item key={p.id} to={`/p/${p.id}/board`} icon={SquareKanban}>
							{p.name}
						</Item>
					))
				)}
			</div>

			<div className="mt-auto space-y-2">
				{online.length > 1 && (
					<div className="flex items-center gap-2 px-2 text-xs text-faint">
						<AvatarStack people={online} size={20} /> here now
					</div>
				)}
				<Menu
					align="start"
					trigger={
						<button type="button" className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-hover pointer-coarse:h-11">
							<Avatar name={user?.name} src={user?.avatar_url} size={22} />
							<span className="min-w-0 flex-1 truncate">{user?.name}</span>
						</button>
					}
				>
					<MenuLabel>{user?.email}</MenuLabel>
					<MenuItem icon={<Keyboard />} onSelect={() => setShortcuts(true)}>
						Keyboard shortcuts
					</MenuItem>
					<MenuSeparator />
					{THEMES.map(([id, label, Icon]) => (
						<MenuItem key={id} icon={<Icon />} onSelect={() => setTheme(id)}>
							<span className="flex-1">{label}</span>
							{theme === id && <Check size={14} className="text-accent" />}
						</MenuItem>
					))}
					<MenuSeparator />
					<MenuItem icon={<LogOut />} onSelect={signOut}>
						Sign out
					</MenuItem>
				</Menu>
			</div>
		</nav>
	);
}
