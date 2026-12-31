import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { isOverdue } from "../lib/dates";

const list = (params, key) => params.get(key)?.split(",").filter(Boolean) || [];

const FLAGS = {
	blocked: (i) => i.open_blockers > 0 && i.status !== "done",
	overdue: isOverdue,
	unestimated: (i) => !i.story_points,
};

/**
 * Filters live in the URL, so a filtered view can be bookmarked or pasted into
 * chat. Within a kind any match counts; different kinds must all match.
 */
export const useFilters = () => {
	const [params, setParams] = useSearchParams();
	const search = params.toString();

	return useMemo(() => {
		const current = new URLSearchParams(search);
		const q = current.get("q") || "";
		const who = list(current, "who");
		const is = list(current, "is"); // "priority:high", "type:bug", "label:api", "flag:blocked"

		const wanted = {};
		for (const entry of is) {
			const [kind, ...value] = entry.split(":");
			(wanted[kind] ||= []).push(value.join(":"));
		}
		const words = q.toLowerCase().split(/\s+/).filter(Boolean);

		const matches = (issue) => {
			if (who.length && !who.includes(issue.assigned_to || "none")) return false;
			for (const [kind, values] of Object.entries(wanted)) {
				const hit = values.some((value) => {
					if (kind === "label") return issue.tags.includes(value);
					if (kind === "flag") return FLAGS[value]?.(issue);
					return issue[kind] === value;
				});
				if (!hit) return false;
			}
			const haystack = `${issue.task_key} ${issue.title} ${issue.tags.join(" ")}`.toLowerCase();
			return words.every((w) => haystack.includes(w));
		};

		const set = (patch) =>
			setParams(
				(prev) => {
					const next = new URLSearchParams(prev);
					for (const [key, value] of Object.entries(patch)) {
						const text = Array.isArray(value) ? value.join(",") : value;
						if (text) next.set(key, text);
						else next.delete(key);
					}
					return next;
				},
				{ replace: true },
			);

		return {
			q,
			who,
			is,
			group: current.get("group") || "",
			view: current.get("view") || "",
			active: Boolean(q || who.length || is.length),
			matches,
			set,
			clear: () => set({ q: "", who: "", is: "" }),
		};
	}, [search, setParams]);
};
