import { Dialog, Kbd } from "../ui/controls";
import { useUiStore } from "../store/useUiStore";
import { MOD } from "../lib/platform";

const GROUPS = [
	[
		"Anywhere",
		[
			["New issue", "C"],
			["Search or jump to", `${MOD} K`],
			["My issues", "M"],
			["Inbox", "N"],
			["This list", "?"],
		],
	],
	[
		"In a project",
		[
			["Board", "B"],
			["Backlog", "P"],
			["Standup", "S"],
			["Reports", "R"],
			["Filter", "/"],
		],
	],
	[
		"On a card",
		[
			["Next or previous", "J", "K"],
			["Left or right", "H", "L"],
			["Open", "Enter"],
			["Assign to me", "I"],
			["Move along, move back", "]", "["],
			["Close the open issue", "Esc"],
		],
	],
	[
		"While typing a title",
		[
			["Priority", "!high"],
			["Assignee", "@name"],
			["Label", "#label"],
			["Estimate", "3pt"],
			["Type", "/bug"],
		],
	],
];

export default function ShortcutsDialog() {
	const { shortcuts, setShortcuts } = useUiStore();
	return (
		<Dialog open={shortcuts} onClose={() => setShortcuts(false)} title="Keyboard shortcuts" width="max-w-2xl">
			<div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
				{GROUPS.map(([name, items]) => (
					<section key={name}>
						<h3 className="mb-1.5 font-semibold">{name}</h3>
						<dl>
							{items.map(([label, ...keys]) => (
								<div key={label} className="flex items-center justify-between border-t border-line py-1.5">
									<dt className="text-mid">{label}</dt>
									<dd className="flex gap-1">
										{keys.map((k) => (
											<Kbd key={k}>{k}</Kbd>
										))}
									</dd>
								</div>
							))}
						</dl>
					</section>
				))}
			</div>
		</Dialog>
	);
}
