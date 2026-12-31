import Invite from "../settings/Invite";
import { Dialog, Loading } from "../ui/controls";
import { keys, useProject } from "../lib/queries";
import { useUiStore } from "../store/useUiStore";

function Body({ projectId }) {
	const { data: project } = useProject(projectId);
	if (!project) return <Loading rows={2} />;
	return <Invite project={project} owner={project.role === "owner"} invalidate={[keys.project(projectId), keys.projects]} />;
}

export default function InviteDialog() {
	const { invite, setInvite } = useUiStore();
	return (
		<Dialog
			open={Boolean(invite)}
			onClose={() => setInvite(null)}
			title="Invite people"
			description="Anyone with the link can join, even without an account yet."
		>
			{invite && <Body projectId={invite} />}
		</Dialog>
	);
}
