import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { keys, useAction } from "../lib/queries";
import { Button, Dialog, Field } from "../ui/controls";
import { useUiStore } from "../store/useUiStore";

const suggestKey = (name) => {
	const words = name.toUpperCase().replace(/[^A-Z ]/g, "").split(/\s+/).filter(Boolean);
	return (words.length > 1 ? words.map((w) => w[0]).join("") : words[0] || "").slice(0, 5);
};

function Form({ onClose }) {
	const navigate = useNavigate();
	const [name, setName] = useState("");
	const [key, setKey] = useState(null); // null until edited by hand
	const create = useAction((body) => api.post("/projects", body), {
		invalidate: [keys.projects],
		onSuccess: (project) => {
			onClose();
			navigate(`/p/${project.id}/board`);
		},
	});
	const shownKey = key ?? suggestKey(name);

	return (
		<form
			className="space-y-4"
			onSubmit={(e) => {
				e.preventDefault();
				create.mutate({ name, ...(shownKey.length >= 2 && { key: shownKey }) });
			}}
		>
			<Field label="Name">
				<input className="field" autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
			</Field>
			<Field label="Key" hint={`Issues will be numbered ${shownKey || "KEY"}-1, ${shownKey || "KEY"}-2 and so on.`}>
				<input
					className="field w-32! uppercase"
					maxLength={10}
					value={shownKey}
					onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
				/>
			</Field>
			<div className="flex justify-end gap-2">
				<Button onClick={onClose}>Cancel</Button>
				<Button type="submit" variant="primary" disabled={!name.trim() || create.isPending}>
					Create project
				</Button>
			</div>
		</form>
	);
}

export default function NewProjectDialog() {
	const { newProject, setNewProject } = useUiStore();
	const close = () => setNewProject(false);
	return (
		<Dialog open={newProject} onClose={close} title="New project">
			<Form onClose={close} />
		</Dialog>
	);
}
