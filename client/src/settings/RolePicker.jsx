import { ChevronDown } from "lucide-react";
import Chip from "../ui/Chip";
import Picker from "../ui/Picker";
import { ROLES, roleLabel } from "./roles";

export function RolePicker({ value, onChange, owner, disabled }) {
	return (
		<Picker
			align="end"
			value={value}
			onChange={onChange}
			disabled={disabled}
			options={owner ? ROLES : ROLES.slice(1)}
			trigger={
				<Chip disabled={disabled} bare={disabled}>
					{roleLabel(value)} {!disabled && <ChevronDown size={13} className="text-faint" />}
				</Chip>
			}
		/>
	);
}
