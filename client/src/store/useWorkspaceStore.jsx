import { create } from "zustand";
import { toast } from "sonner";
import { useAuthStore } from "./useAuthStore";
import { API_BASE } from "../config/api";

const getAuthHeaders = () => {
	const token = useAuthStore.getState().token;
	return {
		"Content-Type": "application/json",
		...(token ? { Authorization: `Bearer ${token}` } : {}),
	};
};

const safeJson = async (res) => {
	const text = await res.text();
	try {
		return JSON.parse(text);
	} catch (e) {
		return { message: text || `HTTP ${res.status} ${res.statusText}` };
	}
};

export const useWorkspaceStore = create((set, get) => ({
	workspaces: [],
	currentWorkspace: null,
	tickets: [],
	wipLimits: {},
	loading: false,
	error: null,

	sprints: [],
	activeSprint: null,
	burndownData: null,
	sprintsLoading: false,

	projectAnalytics: null,
	analyticsLoading: false,
	myWorkData: null,
	myWorkLoading: false,

	notifications: [],
	unreadCount: 0,
	notificationsOpen: false,
	setNotificationsOpen: (open) => set({ notificationsOpen: open }),

	onlineCollaborators: [],
	setOnlineCollaborators: (collaborators) => set({ onlineCollaborators: collaborators || [] }),

	searchResults: { projects: [], tasks: [], comments: [], members: [] },
	isSearching: false,

	isCreateWorkspaceModalOpen: false,
	setIsCreateWorkspaceModalOpen: (isOpen) => set({ isCreateWorkspaceModalOpen: isOpen }),

	isCreateSprintModalOpen: false,
	setIsCreateSprintModalOpen: (isOpen) => set({ isCreateSprintModalOpen: isOpen }),

	isCommandPaletteOpen: false,
	setIsCommandPaletteOpen: (isOpen) => set({ isCommandPaletteOpen: isOpen }),

	isShortcutsOpen: false,
	setIsShortcutsOpen: (isOpen) => set({ isShortcutsOpen: isOpen }),

	isWipLimitModalOpen: false,
	setIsWipLimitModalOpen: (isOpen) => set({ isWipLimitModalOpen: isOpen }),

	isTimeTravelOpen: false,
	setIsTimeTravelOpen: (isOpen) => set({ isTimeTravelOpen: isOpen }),

	isAiDecomposeOpen: false,
	setIsAiDecomposeOpen: (isOpen) => set({ isAiDecomposeOpen: isOpen }),

	selectedTicket: null,
	activityOpen: false,
	activityLogs: [],
	activityTotal: 0,
	activityPage: 1,

	setSelectedTicket: (ticket) => set({ selectedTicket: ticket }),
	setActivityOpen: (isOpen) => set({ activityOpen: isOpen }),

	newTicketCol: null,
	setNewTicketCol: (colId) => set({ newTicketCol: colId }),

	fetchWorkspaces: async () => {
		set({ loading: true, error: null });
		try {
			const res = await fetch(`${API_BASE}/projects`, {
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (!res.ok) throw new Error(data.message || "Failed to fetch workspaces");

			const normalized = (Array.isArray(data) ? data : []).map((ws) => ({
				id: ws.id,
				name: ws.name,
				description: ws.description,
				tickets: ws.total_tickets || 0,
				activeTickets: ws.active_tickets || 0,
				completedTickets: ws.completed_tickets || 0,
				role: ws.role || "member",
				createdAt: ws.created_at,
			}));

			set({ workspaces: normalized, loading: false });
		} catch (err) {
			console.error("Fetch workspaces error:", err);
			set({ error: err.message, loading: false });
		}
	},

	fetchWorkspaceById: async (projectId) => {
		set({ loading: true, error: null });
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}`, {
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (!res.ok) throw new Error(data.message || "Failed to load board details");

			const workspaceTickets = data.tasks || [];
			set({
				currentWorkspace: data,
				tickets: workspaceTickets,
				wipLimits: data.wipLimits || {},
				activeSprint: data.activeSprint || null,
				loading: false,
			});
			return data;
		} catch (err) {
			console.error("Fetch workspace error:", err);
			set({ error: err.message, loading: false });
			toast.error(err.message || "Unable to load workspace");
		}
	},

	createWorkspace: async ({ workspaceName, description }) => {
		try {
			const res = await fetch(`${API_BASE}/projects`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({ name: workspaceName, description }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to create workspace");

			toast.success(`Workspace "${data.name}" created!`);
			get().fetchWorkspaces();
			set({ isCreateWorkspaceModalOpen: false });
			return data;
		} catch (err) {
			console.error("Create workspace error:", err);
			toast.error(err.message || "Failed to create workspace");
		}
	},

	updateWorkspace: async (id, newName) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${id}`, {
				method: "PATCH",
				headers: getAuthHeaders(),
				body: JSON.stringify({ name: newName }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to rename workspace");

			toast.success("Workspace renamed successfully");
			get().fetchWorkspaces();
			if (get().currentWorkspace?.id === id) {
				set((state) => ({
					currentWorkspace: { ...state.currentWorkspace, name: newName },
				}));
			}
		} catch (err) {
			console.error("Update workspace error:", err);
			toast.error(err.message || "Could not rename workspace");
		}
	},

	addMember: async (projectId, email, role = "member") => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/members`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({ email, role }),
			});
			const data = await safeJson(res);
			if (!res.ok) throw new Error(data.message || "Failed to add member");

			toast.success(`Added ${data.member?.name || email} to workspace!`);
			if (get().currentWorkspace?.id === projectId) {
				await get().fetchWorkspaceById(projectId);
			}
			return data;
		} catch (err) {
			console.error("Add member error:", err);
			toast.error(err.message || "Could not add member");
			throw err;
		}
	},

	removeMember: async (projectId, userId) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/members/${userId}`, {
				method: "DELETE",
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (!res.ok) throw new Error(data.message || "Failed to remove member");

			toast.success("Team member removed");
			if (get().currentWorkspace?.id === projectId) {
				await get().fetchWorkspaceById(projectId);
			}
			return data;
		} catch (err) {
			console.error("Remove member error:", err);
			toast.error(err.message || "Could not remove member");
			throw err;
		}
	},

	updateMemberRole: async (projectId, userId, role) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/members/${userId}`, {
				method: "PATCH",
				headers: getAuthHeaders(),
				body: JSON.stringify({ role }),
			});
			const data = await safeJson(res);
			if (!res.ok) throw new Error(data.message || "Failed to update role");

			toast.success("Member role updated");
			if (get().currentWorkspace?.id === projectId) {
				await get().fetchWorkspaceById(projectId);
			}
			return data;
		} catch (err) {
			console.error("Update role error:", err);
			toast.error(err.message || "Could not update member role");
			throw err;
		}
	},

	deleteWorkspace: async (projectId) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}`, {
				method: "DELETE",
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (!res.ok) throw new Error(data.message || "Failed to delete workspace");

			toast.success("Workspace deleted");
			await get().fetchWorkspaces();
			return data;
		} catch (err) {
			console.error("Delete workspace error:", err);
			toast.error(err.message || "Could not delete workspace");
			throw err;
		}
	},

	searchPlatformUsers: async (q) => {
		try {
			const res = await fetch(`${API_BASE}/projects/users/search?q=${encodeURIComponent(q)}`, {
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			return Array.isArray(data) ? data : [];
		} catch (err) {
			console.error("Search users error:", err);
			return [];
		}
	},

	setWipLimit: async (projectId, columnId, limit) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/wip-limits`, {
				method: "PUT",
				headers: getAuthHeaders(),
				body: JSON.stringify({ columnId, limit }),
			});
			if (res.ok) {
				set((state) => ({
					wipLimits: { ...state.wipLimits, [columnId]: parseInt(limit, 10) },
				}));
				toast.success(`WIP limit for ${columnId} updated to ${limit}`);
			}
		} catch (err) {
			console.error("Set WIP limit error:", err);
		}
	},

	fetchSprints: async (projectId) => {
		set({ sprintsLoading: true });
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/sprints`, {
				headers: getAuthHeaders(),
			});
			const data = await res.json();
			if (res.ok) {
				const active = data.find((s) => s.status === "active") || null;
				set({ sprints: data, activeSprint: active, sprintsLoading: false });
			}
		} catch (err) {
			console.error("Fetch sprints error:", err);
			set({ sprintsLoading: false });
		}
	},

	createSprint: async (projectId, sprintData) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/sprints`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify(sprintData),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to create sprint");

			toast.success(`Sprint "${data.name}" created!`);
			get().fetchSprints(projectId);
			set({ isCreateSprintModalOpen: false });
			return data;
		} catch (err) {
			console.error("Create sprint error:", err);
			toast.error(err.message || "Could not create sprint");
		}
	},

	startSprint: async (projectId, sprintId) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/sprints/${sprintId}/start`, {
				method: "PATCH",
				headers: getAuthHeaders(),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to start sprint");

			toast.success(`Sprint "${data.name}" is now Active! 🚀`);
			get().fetchSprints(projectId);
			get().fetchWorkspaceById(projectId);
			return data;
		} catch (err) {
			console.error("Start sprint error:", err);
			toast.error(err.message || "Could not start sprint");
		}
	},

	completeSprint: async (projectId, sprintId) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/sprints/${sprintId}/complete`, {
				method: "PATCH",
				headers: getAuthHeaders(),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to complete sprint");

			toast.success(`Sprint "${data.name}" completed`);
			get().fetchSprints(projectId);
			get().fetchWorkspaceById(projectId);
			return data;
		} catch (err) {
			console.error("Complete sprint error:", err);
			toast.error(err.message || "Could not complete sprint");
		}
	},

	fetchSprintBurndown: async (projectId, sprintId) => {
		try {
			const res = await fetch(`${API_BASE}/projects/${projectId}/sprints/${sprintId}/burndown`, {
				headers: getAuthHeaders(),
			});
			const data = await res.json();
			if (res.ok) {
				set({ burndownData: data });
				return data;
			}
		} catch (err) {
			console.error("Fetch burndown error:", err);
		}
	},

	createTicket: async (ticketData) => {
		const currWs = get().currentWorkspace;
		if (!currWs) return;

		try {
			const res = await fetch(`${API_BASE}/tickets`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({
					projectId: currWs.id,
					...ticketData,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to create ticket");

			toast.success(`Created issue ${data.task_key || ""}`);
			set((state) => ({
				currentWorkspace: state.currentWorkspace
					? {
							...state.currentWorkspace,
							tasks: [data, ...(state.currentWorkspace.tasks || [])],
						}
					: null,
				tickets: [data, ...state.tickets],
			}));
			return data;
		} catch (err) {
			console.error("Create ticket error:", err);
			toast.error(err.message || "Could not create ticket");
		}
	},

	updateTicket: async (taskId, updates) => {
		try {
			const res = await fetch(`${API_BASE}/tickets/${taskId}`, {
				method: "PATCH",
				headers: getAuthHeaders(),
				body: JSON.stringify(updates),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to update ticket");

			toast.success("Changes saved");

			set((state) => {
				const updateList = (list) =>
					(list || []).map((t) => (t.id === taskId ? { ...t, ...data } : t));

				const updatedSelected =
					state.selectedTicket?.id === taskId
						? { ...state.selectedTicket, ...data }
						: state.selectedTicket;

				return {
					tickets: updateList(state.tickets),
					selectedTicket: updatedSelected,
					currentWorkspace: state.currentWorkspace
						? {
								...state.currentWorkspace,
								tasks: updateList(state.currentWorkspace.tasks),
							}
						: null,
				};
			});

			return data;
		} catch (err) {
			console.error("Update ticket error:", err);
			toast.error(err.message || "Could not update task");
		}
	},

	deleteTicket: async (taskId) => {
		try {
			const res = await fetch(`${API_BASE}/tickets/${taskId}`, {
				method: "DELETE",
				headers: getAuthHeaders(),
			});
			if (!res.ok) {
				const errorData = await res.json();
				throw new Error(errorData.message || "Failed to delete task");
			}

			toast.success("Task deleted");

			set((state) => ({
				selectedTicket: null,
				tickets: state.tickets.filter((t) => t.id !== taskId),
				currentWorkspace: state.currentWorkspace
					? {
							...state.currentWorkspace,
							tasks: (state.currentWorkspace.tasks || []).filter((t) => t.id !== taskId),
						}
					: null,
			}));
		} catch (err) {
			console.error("Delete task error:", err);
			toast.error(err.message || "Could not delete task");
		}
	},

	addComment: async (taskId, text) => {
		if (!text || !text.trim()) return;
		const currentWorkspaceId = get().currentWorkspace?.id;
		const tempId = `temp_${Date.now()}`;
		const optimisticComment = {
			id: tempId,
			task_id: taskId,
			body: text.trim(),
			author_name: "You",
			created_at: new Date().toISOString(),
		};

		// 1. Optimistically insert comment immediately (0ms UI lag)
		set((state) => {
			const appendComment = (task) => {
				if (task.id === taskId) {
					return {
						...task,
						comments: [...(task.comments || []), optimisticComment],
					};
				}
				return task;
			};

			return {
				selectedTicket:
					state.selectedTicket?.id === taskId
						? appendComment(state.selectedTicket)
						: state.selectedTicket,
				currentWorkspace: state.currentWorkspace
					? {
							...state.currentWorkspace,
							tasks: (state.currentWorkspace.tasks || []).map(appendComment),
						}
					: null,
			};
		});

		try {
			const res = await fetch(`${API_BASE}/tickets/${taskId}/comments`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({
					body: text.trim(),
					projectId: currentWorkspaceId,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Could not post comment");

			// 2. Reconcile temporary comment with server-returned data
			set((state) => {
				const reconcileComment = (task) => {
					if (task.id === taskId) {
						return {
							...task,
							comments: (task.comments || []).map((c) =>
								c.id === tempId ? data : c
							),
						};
					}
					return task;
				};

				return {
					selectedTicket:
						state.selectedTicket?.id === taskId
							? reconcileComment(state.selectedTicket)
							: state.selectedTicket,
					currentWorkspace: state.currentWorkspace
						? {
								...state.currentWorkspace,
								tasks: (state.currentWorkspace.tasks || []).map(reconcileComment),
							}
						: null,
				};
			});

			return data;
		} catch (err) {
			console.error("Add comment error:", err);
			toast.error(err.message || "Could not post comment");

			// Rollback on network failure
			set((state) => {
				const rollbackComment = (task) => {
					if (task.id === taskId) {
						return {
							...task,
							comments: (task.comments || []).filter((c) => c.id !== tempId),
						};
					}
					return task;
				};

				return {
					selectedTicket:
						state.selectedTicket?.id === taskId
							? rollbackComment(state.selectedTicket)
							: state.selectedTicket,
					currentWorkspace: state.currentWorkspace
						? {
								...state.currentWorkspace,
								tasks: (state.currentWorkspace.tasks || []).map(rollbackComment),
							}
						: null,
				};
			});
		}
	},

	addSubtask: async (taskId, title) => {
		if (!title || !title.trim()) return;
		const tempId = `temp_${Date.now()}`;
		const optimisticSubtask = {
			id: tempId,
			task_id: taskId,
			title: title.trim(),
			is_completed: false,
		};

		set((state) => {
			if (state.selectedTicket?.id === taskId) {
				return {
					selectedTicket: {
						...state.selectedTicket,
						subtasks: [...(state.selectedTicket.subtasks || []), optimisticSubtask],
					},
				};
			}
			return state;
		});

		try {
			const res = await fetch(`${API_BASE}/tickets/${taskId}/subtasks`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({ title: title.trim() }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to add subtask");

			set((state) => {
				if (state.selectedTicket?.id === taskId) {
					return {
						selectedTicket: {
							...state.selectedTicket,
							subtasks: (state.selectedTicket.subtasks || []).map((s) =>
								s.id === tempId ? data : s
							),
						},
					};
				}
				return state;
			});
			return data;
		} catch (err) {
			console.error("Add subtask error:", err);
			toast.error(err.message || "Could not add subtask");
			set((state) => {
				if (state.selectedTicket?.id === taskId) {
					return {
						selectedTicket: {
							...state.selectedTicket,
							subtasks: (state.selectedTicket.subtasks || []).filter((s) => s.id !== tempId),
						},
					};
				}
				return state;
			});
		}
	},

	toggleSubtask: async (taskId, subtaskId, isCompleted) => {
		try {
			const res = await fetch(`${API_BASE}/tickets/${taskId}/subtasks/${subtaskId}`, {
				method: "PATCH",
				headers: getAuthHeaders(),
				body: JSON.stringify({ is_completed: isCompleted }),
			});
			const data = await res.json();
			if (res.ok && get().selectedTicket?.id === taskId) {
				set((state) => ({
					selectedTicket: {
						...state.selectedTicket,
						subtasks: (state.selectedTicket.subtasks || []).map((s) =>
							s.id === subtaskId ? { ...s, is_completed: isCompleted } : s,
						),
					},
				}));
			}
		} catch (err) {
			console.error("Toggle subtask error:", err);
		}
	},

	deleteSubtask: async (taskId, subtaskId) => {
		try {
			await fetch(`${API_BASE}/tickets/${taskId}/subtasks/${subtaskId}`, {
				method: "DELETE",
				headers: getAuthHeaders(),
			});
			if (get().selectedTicket?.id === taskId) {
				set((state) => ({
					selectedTicket: {
						...state.selectedTicket,
						subtasks: (state.selectedTicket.subtasks || []).filter((s) => s.id !== subtaskId),
					},
				}));
			}
		} catch (err) {
			console.error("Delete subtask error:", err);
		}
	},

	addDependency: async (taskId, dependsOnTaskId, dependencyType = "blocks") => {
		try {
			const res = await fetch(`${API_BASE}/tickets/${taskId}/dependencies`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({ dependsOnTaskId, dependencyType }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || "Failed to add dependency");

			toast.success("Dependency link created");
			if (get().selectedTicket?.id === taskId) {
				set((state) => ({
					selectedTicket: {
						...state.selectedTicket,
						dependencies: [...(state.selectedTicket.dependencies || []), data],
					},
				}));
			}
			return data;
		} catch (err) {
			console.error("Add dependency error:", err);
			toast.error(err.message || "Could not add dependency");
		}
	},

	removeDependency: async (taskId, dependencyId) => {
		try {
			await fetch(`${API_BASE}/tickets/${taskId}/dependencies/${dependencyId}`, {
				method: "DELETE",
				headers: getAuthHeaders(),
			});
			toast.success("Dependency removed");
			if (get().selectedTicket?.id === taskId) {
				set((state) => ({
					selectedTicket: {
						...state.selectedTicket,
						dependencies: (state.selectedTicket.dependencies || []).filter(
							(d) => d.id !== dependencyId,
						),
						blockedBy: (state.selectedTicket.blockedBy || []).filter(
							(d) => d.id !== dependencyId,
						),
					},
				}));
			}
		} catch (err) {
			console.error("Remove dependency error:", err);
		}
	},

	fetchNotifications: async () => {
		try {
			const res = await fetch(`${API_BASE}/notifications`, {
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (res.ok) {
				set({
					notifications: data.notifications || [],
					unreadCount: data.unreadCount || 0,
				});
			}
		} catch (err) {
			console.error("Fetch notifications error:", err);
		}
	},

	markNotificationRead: async (id) => {
		try {
			await fetch(`${API_BASE}/notifications/${id}/read`, {
				method: "PATCH",
				headers: getAuthHeaders(),
			});
			set((state) => ({
				notifications: state.notifications.map((n) =>
					n.id === id ? { ...n, is_read: true } : n,
				),
				unreadCount: Math.max(0, state.unreadCount - 1),
			}));
		} catch (err) {
			console.error("Mark notification read error:", err);
		}
	},

	markAllNotificationsRead: async () => {
		try {
			await fetch(`${API_BASE}/notifications/read-all`, {
				method: "PATCH",
				headers: getAuthHeaders(),
			});
			set((state) => ({
				notifications: state.notifications.map((n) => ({ ...n, is_read: true })),
				unreadCount: 0,
			}));
			toast.success("All notifications marked as read");
		} catch (err) {
			console.error("Mark all read error:", err);
		}
	},

	fetchProjectAnalytics: async (projectId) => {
		set({ analyticsLoading: true });
		try {
			const res = await fetch(`${API_BASE}/analytics/projects/${projectId}/analytics`, {
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (res.ok) {
				set({ projectAnalytics: data });
				return data;
			}
		} catch (err) {
			console.error("Fetch analytics error:", err);
		} finally {
			set({ analyticsLoading: false });
		}
	},

	fetchMyWork: async () => {
		set({ myWorkLoading: true });
		try {
			const res = await fetch(`${API_BASE}/analytics/my-work`, {
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (res.ok) {
				set({ myWorkData: data });
				return data;
			}
		} catch (err) {
			console.error("Fetch my work error:", err);
		} finally {
			set({ myWorkLoading: false });
		}
	},

	searchGlobal: async (query) => {
		if (!query || query.trim().length < 2) {
			set({ searchResults: { projects: [], tasks: [], comments: [], members: [] } });
			return;
		}

		set({ isSearching: true });
		try {
			const res = await fetch(`${API_BASE}/search?q=${encodeURIComponent(query.trim())}`, {
				headers: getAuthHeaders(),
			});
			const data = await safeJson(res);
			if (res.ok) {
				set({ searchResults: data, isSearching: false });
			}
		} catch (err) {
			console.error("Search error:", err);
			set({ isSearching: false });
		}
	},

	isArchitectureModalOpen: false,
	setIsArchitectureModalOpen: (isOpen) => set({ isArchitectureModalOpen: isOpen }),

	isGitModalOpen: false,
	setIsGitModalOpen: (isOpen) => set({ isGitModalOpen: isOpen }),

	uploadTaskAttachment: async (taskId, file) => {
		try {
			// Step 1: Request S3 presigned URL
			const presignRes = await fetch(`${API_BASE}/tickets/${taskId}/attachments/presigned-url`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({
					fileName: file.name,
					fileType: file.type,
					fileSize: file.size,
				}),
			});
			const presignData = await safeJson(presignRes);
			if (!presignRes.ok) throw new Error(presignData.message || "Failed to get upload signature");

			// Step 2: Direct upload to S3 / Mock endpoint via PUT
			const uploadTarget = presignData.uploadUrl.startsWith("http")
				? presignData.uploadUrl
				: `${API_BASE.replace('/api', '')}${presignData.uploadUrl}`;

			const s3UploadRes = await fetch(uploadTarget, {
				method: "PUT",
				headers: {
					"Content-Type": file.type || "application/octet-stream",
				},
				body: file,
			});

			if (!s3UploadRes.ok && !presignData.isMock) {
				throw new Error("Direct cloud upload failed");
			}

			// Step 3: Record attachment metadata in Postgres
			const recordRes = await fetch(`${API_BASE}/tickets/${taskId}/attachments`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({
					fileName: presignData.fileName || file.name,
					fileKey: presignData.fileKey,
					fileSize: file.size,
					mimeType: file.type,
					s3Url: presignData.fileUrl,
				}),
			});
			const recordData = await safeJson(recordRes);
			if (!recordRes.ok) throw new Error(recordData.message || "Failed to record attachment");

			const currentSelected = get().selectedTicket;
			if (currentSelected && currentSelected.id === taskId) {
				set({
					selectedTicket: {
						...currentSelected,
						attachments: [recordData, ...(currentSelected.attachments || [])],
					},
				});
			}

			toast.success(`Attached "${file.name}" securely to task`);
			return recordData;
		} catch (err) {
			console.error("Upload error:", err);
			toast.error(err.message || "Failed to upload file attachment");
			throw err;
		}
	},

	deleteTaskAttachment: async (taskId, attachmentId) => {
		try {
			const res = await fetch(`${API_BASE}/tickets/${taskId}/attachments/${attachmentId}`, {
				method: "DELETE",
				headers: getAuthHeaders(),
			});
			if (res.ok) {
				const currentSelected = get().selectedTicket;
				if (currentSelected && currentSelected.id === taskId) {
					set({
						selectedTicket: {
							...currentSelected,
							attachments: (currentSelected.attachments || []).filter((a) => a.id !== attachmentId),
						},
					});
				}
				toast.success("Attachment removed");
			}
		} catch (err) {
			toast.error("Failed to delete attachment");
		}
	},

	simulateGitCommit: async (taskId, { commitHash, commitMessage, authorName, branch }) => {
		try {
			const res = await fetch(`${API_BASE}/webhooks/tasks/${taskId}/commits`, {
				method: "POST",
				headers: getAuthHeaders(),
				body: JSON.stringify({ commitHash, commitMessage, authorName, branch }),
			});
			const data = await safeJson(res);
			if (res.ok) {
				const currentSelected = get().selectedTicket;
				if (currentSelected && currentSelected.id === taskId) {
					set({
						selectedTicket: {
							...currentSelected,
							gitCommits: [data, ...(currentSelected.gitCommits || [])],
						},
					});
				}
				toast.success("Git commit linked to issue");
				return data;
			}
		} catch (err) {
			toast.error("Failed to link Git commit");
		}
	},
}));
