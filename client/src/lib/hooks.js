import { useCallback, useEffect, useRef } from "react";
import { useMatch, useSearchParams } from "react-router-dom";

const isTyping = (el) => el?.closest?.("input, textarea, select, [contenteditable=true]");
const overlayOpen = () => document.querySelector("[role=dialog][data-state=open], [role=menu][data-state=open]");

/** Single-key shortcuts, ignored while typing or while a dialog or menu is open. */
export const useHotkeys = (map) => {
	const latest = useRef(map);
	useEffect(() => {
		latest.current = map;
	});
	useEffect(() => {
		const onKey = (e) => {
			if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
			if (isTyping(e.target) || overlayOpen()) return;
			const handler = latest.current[e.key.length === 1 ? e.key.toLowerCase() : e.key];
			if (handler && handler(e) !== false) e.preventDefault();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
};

export const useProjectId = () => useMatch("/p/:id/*")?.params.id;

/** The open issue lives in the URL, so it can be linked to and Back closes it. */
export const useOpenIssue = () => {
	const [params, setParams] = useSearchParams();
	const routeProject = useProjectId();
	const issueKey = params.get("issue");
	const projectId = params.get("in") || routeProject;

	const open = useCallback(
		(issue) =>
			setParams((prev) => {
				const next = new URLSearchParams(prev);
				next.set("issue", issue.task_key);
				if (issue.project_id && issue.project_id !== routeProject) next.set("in", issue.project_id);
				else next.delete("in");
				return next;
			}),
		[setParams, routeProject],
	);
	const close = useCallback(
		() =>
			setParams((prev) => {
				const next = new URLSearchParams(prev);
				next.delete("issue");
				next.delete("in");
				return next;
			}),
		[setParams],
	);
	return { issueKey, projectId, open, close };
};

export const useTitle = (title) => {
	useEffect(() => {
		document.title = title ? `${title} · Flux` : "Flux";
	}, [title]);
};
