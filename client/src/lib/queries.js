import { useCallback } from "react";
import {
	QueryClient,
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "./api";
import { byPosition, patchIssue } from "./issues";

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 30_000,
			retry: (count, err) => count < 2 && !(err.status >= 400 && err.status < 500),
		},
	},
});

export const keys = {
	projects: ["projects"],
	project: (id) => ["project", id],
	issues: (id) => ["issues", id],
	sprints: (id) => ["sprints", id],
	reports: (id) => ["reports", id],
	burndown: (id, sprintId) => ["reports", id, "burndown", sprintId],
	activity: (id) => ["activity", id],
	issue: (id) => ["issue", id],
	history: (id) => ["history", id],
	myWork: ["my-work"],
	notifications: ["notifications"],
};

// Reading --------------------------------------------------------------------

export const useProjects = () =>
	useQuery({ queryKey: keys.projects, queryFn: () => api.get("/projects") });

export const useProject = (id) =>
	useQuery({ queryKey: keys.project(id), queryFn: () => api.get(`/projects/${id}`), enabled: Boolean(id) });

export const useIssues = (id) =>
	useQuery({ queryKey: keys.issues(id), queryFn: () => api.get(`/projects/${id}/issues`), enabled: Boolean(id) });

export const useSprints = (id) =>
	useQuery({ queryKey: keys.sprints(id), queryFn: () => api.get(`/projects/${id}/sprints`), enabled: Boolean(id) });

export const useIssue = (id) =>
	useQuery({ queryKey: keys.issue(id), queryFn: () => api.get(`/tickets/${id}`), enabled: Boolean(id) });

export const useIssueHistory = (id, enabled) =>
	useQuery({ queryKey: keys.history(id), queryFn: () => api.get(`/tickets/${id}/activity`), enabled });

export const useMyWork = () =>
	useQuery({ queryKey: keys.myWork, queryFn: () => api.get("/analytics/my-work") });

export const useNotifications = () =>
	useQuery({ queryKey: keys.notifications, queryFn: () => api.get("/notifications") });

export const useReports = (id) =>
	useQuery({ queryKey: keys.reports(id), queryFn: () => api.get(`/analytics/projects/${id}/analytics`) });

export const useBurndown = (id, sprintId) =>
	useQuery({
		queryKey: keys.burndown(id, sprintId),
		queryFn: () => api.get(`/projects/${id}/sprints/${sprintId}/burndown`),
		enabled: Boolean(sprintId),
	});

export const useStandup = (id, since) =>
	useQuery({
		queryKey: [...keys.reports(id), "standup", since],
		queryFn: () => api.get(`/analytics/projects/${id}/standup?since=${encodeURIComponent(since)}`),
	});

export const useActivity = (id) =>
	useInfiniteQuery({
		queryKey: keys.activity(id),
		queryFn: ({ pageParam }) =>
			api.get(`/activity-logs/${id}${pageParam ? `?before=${encodeURIComponent(pageParam)}` : ""}`),
		initialPageParam: null,
		getNextPageParam: (page) => page.next,
	});

// Keeping cached issues current ------------------------------------------------

/**
 * Issues with a change on its way to the server. While one is in flight, live
 * updates for it are held back: they may describe the moment before the change,
 * and would make the card jump back and forth.
 */
const inFlight = new Map();
const hold = (ids) => ids.forEach((id) => inFlight.set(id, (inFlight.get(id) || 0) + 1));
const release = (ids) =>
	ids.forEach((id) => {
		const n = inFlight.get(id) - 1;
		if (n > 0) inFlight.set(id, n);
		else inFlight.delete(id);
	});

const mapIssues = (client, projectId, fn) => {
	client.setQueryData(keys.issues(projectId), (list) => list && fn(list));
};

export const receiveIssues = (client, projectId, issues) => {
	const known = new Map(client.getQueryData(keys.issues(projectId))?.map((i) => [i.id, i.updated_at]));
	// With several API servers, two updates can arrive in the wrong order: skip the older.
	const fresh = issues.filter((i) => !inFlight.has(i.id) && !(i.updated_at < known.get(i.id)));
	const byId = new Map(fresh.map((i) => [i.id, i]));
	mapIssues(client, projectId, (list) =>
		[...list.map((i) => byId.get(i.id) || i), ...fresh.filter((i) => !known.has(i.id))].sort(byPosition),
	);
	for (const issue of fresh) {
		client.setQueryData(keys.issue(issue.id), (old) => old && { ...old, ...issue });
	}
};

export const dropIssues = (client, projectId, ids) => {
	const gone = new Set(ids);
	mapIssues(client, projectId, (list) => list.filter((i) => !gone.has(i.id)));
};

/** Numbers derived from issues: refetch them next time they are looked at. */
export const refreshDerived = (client, projectId) => {
	client.invalidateQueries({ queryKey: keys.sprints(projectId) });
	client.invalidateQueries({ queryKey: keys.reports(projectId) });
	client.invalidateQueries({ queryKey: keys.activity(projectId) });
	client.invalidateQueries({ queryKey: keys.myWork });
	client.invalidateQueries({ queryKey: keys.projects });
	client.invalidateQueries({ queryKey: ["history"] });
};

// Changing ---------------------------------------------------------------------

/** Show the change at once, send it, and put things back if it fails. */
const useOptimisticIssues = (projectId, send) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: send,
		onMutate: async ({ ids, patch }) => {
			hold(ids);
			await client.cancelQueries({ queryKey: keys.issues(projectId) });
			const members = client.getQueryData(keys.project(projectId))?.members;
			const touched = new Set(ids);
			const apply = (i) => (touched.has(i.id) ? patchIssue(i, patch, members) : i);

			const before = new Map();
			for (const issue of client.getQueryData(keys.issues(projectId)) || []) {
				if (touched.has(issue.id)) before.set(issue.id, issue);
			}
			mapIssues(client, projectId, (list) => list.map(apply).sort(byPosition));
			client.setQueryData(keys.myWork, (list) => list?.map(apply));
			for (const id of ids) client.setQueryData(keys.issue(id), (old) => old && apply(old));
			return { before };
		},
		onSuccess: (result, { ids }) => {
			release(ids);
			receiveIssues(client, projectId, [result].flat());
		},
		onError: (err, { ids }, context) => {
			release(ids);
			receiveIssues(client, projectId, [...(context?.before.values() || [])]);
			for (const id of ids) client.invalidateQueries({ queryKey: keys.issue(id) });
			client.invalidateQueries({ queryKey: keys.issues(projectId) });
			toast.error(err.message);
		},
		onSettled: () => refreshDerived(client, projectId),
	});
};

/** `update(ids, patch)` for one issue or many. */
export const useUpdateIssues = (projectId) => {
	const { mutate } = useOptimisticIssues(projectId, ({ ids, patch }) =>
		ids.length === 1
			? api.patch(`/tickets/${ids[0]}`, patch)
			: api.patch(`/projects/${projectId}/issues/bulk`, { ids, patch }),
	);
	return useCallback((ids, patch) => mutate({ ids: [ids].flat(), patch }), [mutate]);
};

/** Drop an issue between neighbours, optionally changing its status, sprint and so on. */
export const useMoveIssue = (projectId) => {
	const { mutate } = useOptimisticIssues(projectId, ({ ids, patch, afterId, beforeId }) => {
		// The server ranks by neighbour; the position here is only for display.
		return api.patch(`/tickets/${ids[0]}/move`, { ...patch, position: undefined, afterId, beforeId });
	});
	/** `list` is the destination in display order, without the issue being moved. */
	return (issue, patch, list, index) => {
		const after = list[index - 1];
		const before = list[index];
		const position =
			after && before
				? (after.position + before.position) / 2
				: after
					? after.position + 1
					: before
						? before.position - 1
						: issue.position;
		mutate({
			ids: [issue.id],
			patch: { ...patch, position },
			afterId: after?.id,
			beforeId: after ? undefined : before?.id,
		});
	};
};

export const useCreateIssue = () => {
	const client = useQueryClient();
	return useMutation({
		// Naming the issue here makes a repeated request harmless.
		mutationFn: (fields) => api.post("/tickets", { id: window.crypto.randomUUID?.(), ...fields }),
		onSuccess: (issue) => {
			receiveIssues(client, issue.project_id, [issue]);
			refreshDerived(client, issue.project_id);
		},
		onError: (err) => toast.error(err.message),
	});
};

export const useDeleteIssues = (projectId) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: (ids) => api.post(`/projects/${projectId}/issues/bulk-delete`, { ids }),
		onSuccess: ({ ids }) => {
			dropIssues(client, projectId, ids);
			refreshDerived(client, projectId);
			toast(ids.length === 1 ? "Issue deleted" : `${ids.length} issues deleted`);
		},
		onError: (err) => toast.error(err.message),
	});
};

/** A write that simply refetches what it affects. */
export const useAction = (send, { invalidate = [], success, onSuccess } = {}) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: send,
		onSuccess: (data, variables) => {
			for (const queryKey of invalidate) client.invalidateQueries({ queryKey });
			if (success) toast.success(typeof success === "function" ? success(data, variables) : success);
			onSuccess?.(data, variables);
		},
		onError: (err) => toast.error(err.message),
	});
};
