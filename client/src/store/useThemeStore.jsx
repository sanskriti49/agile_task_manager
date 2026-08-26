import { create } from "zustand";
import { persist } from "zustand/middleware";

const applyThemeToDocument = (theme) => {
	if (typeof document === "undefined") return;
	const root = document.documentElement;
	if (theme === "dark") {
		root.classList.add("dark");
		root.setAttribute("data-theme", "dark");
		root.style.colorScheme = "dark";
	} else {
		root.classList.remove("dark");
		root.setAttribute("data-theme", "light");
		root.style.colorScheme = "light";
	}
};

export const useThemeStore = create(
	persist(
		(set, get) => ({
			theme: "dark",

			toggleTheme: () => {
				const nextTheme = get().theme === "dark" ? "light" : "dark";
				set({ theme: nextTheme });
				applyThemeToDocument(nextTheme);
			},

			setTheme: (theme) => {
				set({ theme });
				applyThemeToDocument(theme);
			},

			initTheme: () => {
				const current = get().theme || "dark";
				applyThemeToDocument(current);
			},
		}),
		{
			name: "flux-theme-storage",
			onRehydrateStorage: () => (state) => {
				if (state?.theme) {
					applyThemeToDocument(state.theme);
				}
			},
		},
	),
);

// Immediately synchronize on load so there is zero flash
if (typeof window !== "undefined") {
	try {
		const stored = localStorage.getItem("flux-theme-storage");
		const parsed = stored ? JSON.parse(stored) : null;
		const initialTheme = parsed?.state?.theme || "dark";
		applyThemeToDocument(initialTheme);
	} catch (e) {
		applyThemeToDocument("dark");
	}
}
