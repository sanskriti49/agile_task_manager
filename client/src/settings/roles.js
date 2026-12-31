import { toast } from "sonner";

export const ROLES = [
	{ value: "admin", label: "Admin", hint: "Manages people" },
	{ value: "member", label: "Member", hint: "Edits issues" },
	{ value: "viewer", label: "Viewer", hint: "Reads only" },
];
export const roleLabel = (role) => (role === "owner" ? "Owner" : ROLES.find((r) => r.value === role)?.label);

export const copy = (text, message = "Copied") =>
	navigator.clipboard.writeText(text).then(
		() => toast(message),
		() => toast.error("Your browser blocked copying"),
	);
