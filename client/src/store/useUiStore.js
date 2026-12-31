import { create } from "zustand";

/** Which app-wide overlays are open. Anything worth linking to lives in the URL instead. */
export const useUiStore = create((set) => ({
	create: null, // defaults for the new-issue dialog, or null when closed
	openCreate: (defaults = {}) => set({ create: defaults, palette: false }),
	closeCreate: () => set({ create: null }),

	palette: false,
	setPalette: (palette) => set({ palette }),

	shortcuts: false,
	setShortcuts: (shortcuts) => set({ shortcuts }),

	newProject: false,
	setNewProject: (newProject) => set({ newProject }),

	invite: null, // the project someone is being invited to
	setInvite: (invite) => set({ invite }),

	drawer: false, // the sidebar on small screens
	setDrawer: (drawer) => set({ drawer }),
}));
