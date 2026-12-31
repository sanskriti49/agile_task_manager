import { Menu as MenuIcon } from "lucide-react";
import { useUiStore } from "../store/useUiStore";
import { useTitle } from "../lib/hooks";
import { IconButton } from "./controls";

/** Page heading with its controls. Below `lg` it also holds the button that opens the sidebar. */
export function PageHeader({ title, meta, children }) {
	const setDrawer = useUiStore((s) => s.setDrawer);
	useTitle(title);
	return (
		<header className="flex min-h-13 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 lg:px-6">
			<IconButton label="Open menu" className="-ml-1.5 lg:hidden" onClick={() => setDrawer(true)}>
				<MenuIcon size={18} />
			</IconButton>
			<h1 className="text-[17px] font-semibold tracking-tight">{title}</h1>
			{meta && <div className="min-w-0 text-mid">{meta}</div>}
			<div className="ml-auto flex items-center gap-2">{children}</div>
		</header>
	);
}
