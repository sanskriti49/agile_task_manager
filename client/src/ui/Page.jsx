import { Menu as MenuIcon, Plus } from "lucide-react";
import { useUiStore } from "../store/useUiStore";
import { useTitle } from "../lib/hooks";
import { IconButton } from "./controls";

/** Page heading with its controls. Below `lg` the sidebar is hidden, so it also holds the menu and New issue. */
export function PageHeader({ title, meta, children }) {
	const { setDrawer, openCreate } = useUiStore();
	useTitle(title);
	return (
		<header className="flex min-h-13 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 lg:px-6">
			<IconButton label="Open menu" className="-ml-1.5 lg:hidden" onClick={() => setDrawer(true)}>
				<MenuIcon size={18} />
			</IconButton>
			<h1 className="text-[17px] font-semibold tracking-tight">{title}</h1>
			{meta && <div className="min-w-0 text-mid">{meta}</div>}
			<div className="ml-auto flex items-center gap-2">
				{children}
				<button
					type="button"
					aria-label="New issue"
					onClick={() => openCreate()}
					className="grid size-9 place-items-center rounded-md bg-accent text-on-accent lg:hidden"
				>
					<Plus size={18} strokeWidth={2.4} />
				</button>
			</div>
		</header>
	);
}
