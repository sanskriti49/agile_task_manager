import { useNavigate } from "react-router-dom";
import { AtSign, CalendarRange, GitCommitHorizontal, MessageSquare, UserRoundPlus } from "lucide-react";
import { PageHeader } from "../ui/Page";
import { Button, Empty, Failed, Loading } from "../ui/controls";
import { api } from "../lib/api";
import { keys, useAction, useNotifications } from "../lib/queries";
import { useOpenIssue } from "../lib/hooks";
import { timeAgo } from "../lib/dates";

const ICONS = { mention: AtSign, comment: MessageSquare, assignment: UserRoundPlus, git: GitCommitHorizontal };

export default function InboxPage() {
	const navigate = useNavigate();
	const { open } = useOpenIssue();
	const { data, error, refetch } = useNotifications();
	const invalidate = [keys.notifications];
	const read = useAction((id) => api.patch(`/notifications/${id}/read`), { invalidate });
	const readAll = useAction(() => api.patch("/notifications/read-all"), { invalidate });

	const visit = (n) => {
		if (!n.is_read) read.mutate(n.id);
		if (n.task_key) open({ task_key: n.task_key, project_id: n.project_id });
		else if (n.project_id) navigate(`/p/${n.project_id}/board`);
	};

	return (
		<>
			<PageHeader title="Inbox">
				{data?.unreadCount > 0 && <Button onClick={() => readAll.mutate()}>Mark all read</Button>}
			</PageHeader>
			<div className="flex-1 overflow-y-auto px-4 pb-10 lg:px-6">
				<div className="max-w-3xl">
					{error ? (
						<Failed error={error} retry={refetch} />
					) : !data ? (
						<Loading className="h-14" />
					) : data.notifications.length === 0 ? (
						<Empty title="Nothing new">You'll hear when someone assigns you an issue, mentions you or comments on your work.</Empty>
					) : (
						<ul>
							{data.notifications.map((n) => {
								const Icon = ICONS[n.type] || CalendarRange;
								return (
									<li key={n.id}>
										<button
											type="button"
											onClick={() => visit(n)}
											className="flex w-full items-start gap-3 rounded-md px-2 py-2.5 text-left hover:bg-hover"
										>
											<Icon size={16} className="mt-0.5 shrink-0 text-faint" aria-hidden="true" />
											<span className="min-w-0 flex-1">
												<span className={`block truncate ${n.is_read ? "" : "font-semibold"}`}>{n.title}</span>
												<span className="line-clamp-2 break-words text-mid">{n.message}</span>
											</span>
											<span className="flex shrink-0 items-center gap-2 text-xs text-faint">
												{timeAgo(n.created_at)}
												<span className={`size-2 rounded-full ${n.is_read ? "" : "bg-accent"}`}>
													{!n.is_read && <span className="sr-only">Unread</span>}
												</span>
											</span>
										</button>
									</li>
								);
							})}
						</ul>
					)}
				</div>
			</div>
		</>
	);
}
