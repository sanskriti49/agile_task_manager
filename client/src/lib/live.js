import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { API_ORIGIN } from "./api";
import { dropIssues, keys, receiveIssues, refreshDerived } from "./queries";
import { useAuthStore } from "../store/useAuthStore";

/**
 * One connection for the signed-in person. Changes made by others are written
 * straight into the query cache; nothing polls.
 */
export const useLive = (projectId) => {
	const client = useQueryClient();
	const token = useAuthStore((s) => s.token);
	const [socket, setSocket] = useState(null);
	const [presence, setPresence] = useState({ projectId: null, users: [] });

	useEffect(() => {
		if (!token) return;
		const s = io(API_ORIGIN || undefined, { auth: { token }, transports: ["websocket", "polling"] });
		// eslint-disable-next-line react-hooks/set-state-in-effect -- the socket exists only while signed in
		setSocket(s);

		s.on("issues:updated", (e) => {
			receiveIssues(client, e.projectId, e.issues);
			refreshDerived(client, e.projectId);
		});
		s.on("issues:removed", (e) => {
			dropIssues(client, e.projectId, e.ids);
			refreshDerived(client, e.projectId);
		});
		s.on("issues:refresh", (e) => client.invalidateQueries({ queryKey: keys.issues(e.projectId) }));
		s.on("issue:detail", (e) => client.invalidateQueries({ queryKey: keys.issue(e.taskId) }));
		s.on("sprints:changed", (e) => refreshDerived(client, e.projectId));
		s.on("project:changed", (e) => client.invalidateQueries({ queryKey: keys.project(e.projectId) }));
		s.on("project:deleted", () => client.invalidateQueries({ queryKey: keys.projects }));
		s.on("notification", () => {
			client.invalidateQueries({ queryKey: keys.notifications });
			client.invalidateQueries({ queryKey: keys.projects });
		});
		s.on("presence", setPresence);
		// Anything missed while offline is picked up by refetching what is on screen.
		s.io.on("reconnect", () => client.invalidateQueries());
		return () => s.close();
	}, [token, client]);

	useEffect(() => {
		if (!socket || !projectId) return;
		const join = () => socket.emit("join_project", projectId);
		if (socket.connected) join();
		socket.on("connect", join);
		return () => {
			socket.off("connect", join);
			socket.emit("leave_project");
		};
	}, [socket, projectId]);

	return presence.projectId === projectId ? presence.users : [];
};
