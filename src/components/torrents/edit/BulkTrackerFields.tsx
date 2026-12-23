import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";

import type { BulkTrackerForm } from "./editForm";

/**
 * Announce URLs of several torrents: find and replace a piece of text (a
 * passkey, a domain), remove the URLs containing a text, add URLs. Each
 * torrent's own list is only read when one of them is filled.
 */
export function BulkTrackerFields({
	id,
	value,
	onChange,
	describedBy,
}: {
	id: string;
	value: BulkTrackerForm;
	onChange: (value: BulkTrackerForm) => void;
	describedBy?: string;
}) {
	const { t } = useTranslation();
	const set = (field: keyof BulkTrackerForm, text: string) =>
		onChange({ ...value, [field]: text });
	return (
		<div
			role="group"
			aria-labelledby={`${id}-label`}
			aria-describedby={describedBy}
			className="grid gap-3"
		>
			<div className="grid gap-3 sm:grid-cols-2">
				<div className="grid gap-1.5">
					<Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
						{t("edit.bulkFind")}
					</Label>
					<Input
						id={id}
						value={value.find}
						onChange={(event) => set("find", event.target.value)}
						placeholder="passkey=OLD"
						autoComplete="off"
						className="font-mono text-xs"
					/>
				</div>
				<div className="grid gap-1.5">
					<Label
						htmlFor={`${id}-replace`}
						className="text-xs font-normal text-muted-foreground"
					>
						{t("edit.bulkReplace")}
					</Label>
					<Input
						id={`${id}-replace`}
						value={value.replace}
						onChange={(event) => set("replace", event.target.value)}
						placeholder="passkey=NEW"
						autoComplete="off"
						className="font-mono text-xs"
					/>
				</div>
			</div>
			<div className="grid gap-1.5">
				<Label
					htmlFor={`${id}-remove`}
					className="text-xs font-normal text-muted-foreground"
				>
					{t("edit.bulkRemove")}
				</Label>
				<Input
					id={`${id}-remove`}
					value={value.remove}
					onChange={(event) => set("remove", event.target.value)}
					placeholder="tracker.old.org"
					autoComplete="off"
					className="font-mono text-xs"
				/>
			</div>
			<div className="grid gap-1.5">
				<Label
					htmlFor={`${id}-add`}
					className="text-xs font-normal text-muted-foreground"
				>
					{t("edit.bulkAdd")}
				</Label>
				<textarea
					id={`${id}-add`}
					rows={2}
					value={value.add}
					onChange={(event) => set("add", event.target.value)}
					placeholder="udp://tracker.example.org:1337/announce"
					className="min-h-16 w-full resize-y break-all rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs placeholder:font-sans placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
				/>
			</div>
		</div>
	);
}
