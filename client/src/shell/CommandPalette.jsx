import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { Dialog as RDialog } from "radix-ui";
import { ChartNoAxesColumn, CircleUserRound, Inbox, LayoutList, MessageSquare, MessagesSquare, Moon, Plus, Settings, SquareKanban, Sun } from "lucide-react";
import { api } from "../lib/api";
import { useProjects } from "../lib/queries";
import { useProjectId } from "../lib/hooks";
import { StatusIcon } from "../ui/icons";
import { useThemeStore } from "../store/useThemeStore";
import { useUiStore } from "../store/useUiStore";

const useDebounced = (value, ms) => {
	const [settled, setSettled] = useState(value);
	useEffect(() => {
		const timer = setTimeout(() => setSettled(value), ms);
		return () => clearTimeout(timer);
	}, [value, ms]);
	return settled;
};

function Row({ icon, children, hint, ...props }) {
	return (
		<Command.Item
			className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 data-[selected=true]:bg-hover"
			{...props}
		>
			<span className="grid w-4 shrink-0 place-items-center text-faint">{icon}</span>
			<span className="min-w-0 flex-1 truncate">{children}</span>
			{hint && <span className="shrink-0 text-xs text-faint">{hint}</span>}
		</Command.Item>
	);
}

const HEADING =
	"[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-faint";

function Palette({ onClose }) {
	const navigate = useNavigate();
	const projectId = useProjectId();
	const { data: projects = [] } = useProjects();
	const openCreate = useUiStore((s) => s.openCreate);
	const setTheme = useThemeStore((s) => s.setTheme);
	const [text, setText] = useState("");
	const query = useDebounced(text.trim(), 120);
	const { data: found, isFetching } = useQuery({
		queryKey: ["search", query],
		queryFn: () => api.get(`/search?q=${encodeURIComponent(query)}`),
		enabled: query.length >= 2,
		placeholderData: keepPreviousData,
	});

	const go = (path) => () => {
		onClose();
		navigate(path);
	};
	const matches = (label) => !text.trim() || label.toLowerCase().includes(text.trim().toLowerCase());
	const dark = document.documentElement.classList.contains("dark");

	const actions = [
		{ label: "New issue", hint: "C", icon: Plus, run: () => openCreate(text.trim() && { title: text.trim() }) },
		...(projectId
			? [
					["Board", "board", SquareKanban, "B"],
					["Backlog", "backlog", LayoutList, "P"],
					["Standup", "standup", MessagesSquare, "S"],
					["Reports", "reports", ChartNoAxesColumn, "R"],
					["Settings", "settings", Settings],
				].map(([label, page, icon, hint]) => ({ label, icon, hint, run: go(`/p/${projectId}/${page}`) }))
			: []),
		{ label: "My issues", hint: "M", icon: CircleUserRound, run: go("/my-issues") },
		{ label: "Inbox", hint: "N", icon: Inbox, run: go("/inbox") },
		{
			label: dark ? "Use the light theme" : "Use the dark theme",
			icon: dark ? Sun : Moon,
			run: () => {
				setTheme(dark ? "light" : "dark");
				onClose();
			},
		},
	].filter((a) => matches(a.label));

	const searching = text.trim().length >= 2;
	const issues = searching ? found?.issues || [] : [];
	const comments = searching ? found?.comments || [] : [];
	const shownProjects = projects.filter((p) => matches(p.name) || matches(p.key));

	return (
		<Command loop shouldFilter={false} label="Search or jump to">
			<Command.Input
				autoFocus
				value={text}
				onValueChange={setText}
				placeholder="Search issues, comments and projects"
				className="w-full border-b border-line bg-transparent px-4 py-3.5 text-base"
			/>
			<Command.List className="max-h-[min(420px,60dvh)] overflow-y-auto p-1.5">
				{issues.length > 0 && (
					<Command.Group heading="Issues" className={HEADING}>
						{issues.map((i) => (
							<Row
								key={i.id}
								value={i.id}
								icon={<StatusIcon status={i.status} />}
								hint={i.project_name}
								onSelect={go(`/p/${i.project_id}/board?issue=${i.task_key}`)}
							>
								<span className="mr-2 tabular-nums text-faint">{i.task_key}</span>
								{i.title}
							</Row>
						))}
					</Command.Group>
				)}
				{comments.length > 0 && (
					<Command.Group heading="Comments" className={HEADING}>
						{comments.map((c) => (
							<Row
								key={c.id}
								value={c.id}
								icon={<MessageSquare size={14} />}
								hint={c.task_key}
								onSelect={go(`/p/${c.project_id}/board?issue=${c.task_key}`)}
							>
								{c.author_name}: {c.body}
							</Row>
						))}
					</Command.Group>
				)}
				{shownProjects.length > 0 && (
					<Command.Group heading="Projects" className={HEADING}>
						{shownProjects.slice(0, 6).map((p) => (
							<Row key={p.id} value={p.id} icon={<SquareKanban size={15} />} hint={p.key} onSelect={go(`/p/${p.id}/board`)}>
								{p.name}
							</Row>
						))}
					</Command.Group>
				)}
				{actions.length > 0 && (
					<Command.Group heading="Actions" className={HEADING}>
						{actions.map(({ label, hint, icon: Icon, run }) => (
							<Row key={label} value={label} icon={<Icon size={15} />} hint={hint} onSelect={run}>
								{label}
							</Row>
						))}
					</Command.Group>
				)}
				{searching && !isFetching && issues.length + comments.length + shownProjects.length + actions.length === 0 && (
					<Command.Group className={HEADING}>
						<Row value="create" icon={<Plus size={15} />} onSelect={() => openCreate({ title: text.trim() })}>
							Nothing found. Create “{text.trim()}”
						</Row>
					</Command.Group>
				)}
			</Command.List>
		</Command>
	);
}

export default function CommandPalette() {
	const { palette, setPalette } = useUiStore();
	return (
		<RDialog.Root open={palette} onOpenChange={setPalette}>
			<RDialog.Portal>
				<RDialog.Overlay className="fixed inset-0 z-50 bg-black/35 dark:bg-black/60" />
				<RDialog.Content
					aria-describedby=""
					className="pop fixed inset-x-3 top-[12dvh] z-50 mx-auto max-w-xl overflow-hidden rounded-xl bg-raised shadow-pop outline-none"
				>
					<RDialog.Title className="sr-only">Search or jump to</RDialog.Title>
					<Palette onClose={() => setPalette(false)} />
				</RDialog.Content>
			</RDialog.Portal>
		</RDialog.Root>
	);
}
