import { create } from "zustand";
import { persist } from "zustand/middleware";

const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

const apply = (theme) => {
	const dark = theme === "dark" || (theme === "system" && systemDark.matches);
	document.documentElement.classList.toggle("dark", dark);
};

export const useThemeStore = create(
	persist(
		(set) => ({
			theme: "system",
			setTheme: (theme) => set({ theme }),
		}),
		{ name: "flux-theme" },
	),
);

apply(useThemeStore.getState().theme);
useThemeStore.subscribe((state) => apply(state.theme));
systemDark.addEventListener("change", () => apply(useThemeStore.getState().theme));
