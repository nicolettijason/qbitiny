import { useRef, useState } from "react";
import { Plus, Trash2, Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTorrentTrackers } from "@/hooks/useApi";
import { cn } from "@/lib/utils";
import { useTranslation, type TranslationKey } from "@/i18n";

import { isValidTrackerUrl } from "./editForm";
import { isTrackerChangesEmpty, type TrackerChanges } from "./editPlan";

interface Row {
	key: number;
	/** URL on the server, null for a tracker being added. */
	original: string | null;
	url: string;
	removed: boolean;
}

/** DHT, PeX and LSD are listed with the trackers but cannot be edited. */
const isPseudoTracker = (url: string) => /^\*\* \[.+\] \*\*$/.test(url);

function rowError(row: Row, rows: Row[]): TranslationKey | null {
	if (row.removed) return null;
	const url = row.url.trim();
	if (!url) return row.original ? "edit.errorRequired" : null;
	if (!isValidTrackerUrl(url)) return "edit.errorTrackerUrl";
	const duplicate = rows.some(
		(other) => other !== row && !other.removed && other.url.trim() === url,
	);
	return duplicate ? "edit.errorTrackerDuplicate" : null;
}

function toTrackerChanges(rows: Row[]): TrackerChanges {
	const changes: TrackerChanges = { edited: [], added: [], removed: [] };
	for (const row of rows) {
		const url = row.url.trim();
		if (row.original === null) {
			if (!row.removed && url) changes.added.push(url);
		} else if (row.removed) changes.removed.push(row.original);
		else if (url !== row.original)
			changes.edited.push({ from: row.original, to: url });
	}
	return changes;
}

/**
 * Announce URLs of one torrent: edit, remove, add. Edits keep the tracker's
 * tier (editTracker) instead of removing and adding it again.
 */
export function TrackerEditor({
	id,
	hash,
	onChange,
}: {
	id: string;
	hash: string;
	/** undefined = nothing changed. `valid`: every URL can be sent. */
	onChange: (changes: TrackerChanges | undefined, valid: boolean) => void;
}) {
	const { t } = useTranslation();
	const { data, isLoading } = useTorrentTrackers(hash);
	// Follows the server until the first edit, then keeps the user's list.
	const [edited, setEdited] = useState<Row[] | null>(null);
	const nextKey = useRef(10_000);

	const loaded: Row[] = (data ?? [])
		.filter((tracker) => !isPseudoTracker(tracker.url))
		.map((tracker, index) => ({
			key: index,
			original: tracker.url,
			url: tracker.url,
			removed: false,
		}));
	const rows = edited ?? loaded;

	const update = (change: (rows: Row[]) => Row[]) => {
		const next = change(rows);
		setEdited(next);
		const changes = toTrackerChanges(next);
		onChange(
			isTrackerChangesEmpty(changes) ? undefined : changes,
			next.every((row) => !rowError(row, next)),
		);
	};
	const patch = (key: number, values: Partial<Row>) =>
		update((current) =>
			current.map((row) => (row.key === key ? { ...row, ...values } : row)),
		);

	if (isLoading && !data)
		return <p className="text-sm text-muted-foreground">{t("edit.trackersLoading")}</p>;

	return (
		<div
			id={id}
			role="group"
			aria-labelledby={`${id}-label`}
			className="grid gap-2"
		>
			{rows.length === 0 && (
				<p className="text-sm text-muted-foreground">{t("edit.noTrackers")}</p>
			)}
			{rows.map((row, index) => {
				const error = rowError(row, rows);
				const changed = row.original !== null && row.url.trim() !== row.original;
				const label = t("edit.trackerUrl", { index: index + 1 });
				return (
					<div key={row.key} className="grid gap-1">
						<div className="flex items-center gap-2">
							<Input
								value={row.url}
								disabled={row.removed}
								placeholder="udp://tracker.example.org:1337/announce"
								onChange={(event) => patch(row.key, { url: event.target.value })}
								aria-label={label}
								aria-invalid={!!error}
								className={cn(
									"font-mono text-xs",
									row.removed && "line-through",
									(changed || row.original === null) &&
										!row.removed &&
										"border-primary",
								)}
							/>
							{row.removed ? (
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="h-9 w-9 shrink-0"
									onClick={() => patch(row.key, { removed: false })}
									title={t("edit.restoreTracker")}
									aria-label={`${t("edit.restoreTracker")} (${label})`}
								>
									<Undo2 className="h-4 w-4" />
								</Button>
							) : (
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
									onClick={() =>
										row.original === null
											? update((current) =>
													current.filter((other) => other.key !== row.key),
												)
											: patch(row.key, { removed: true })
									}
									title={t("edit.removeTracker")}
									aria-label={`${t("edit.removeTracker")} (${label})`}
								>
									<Trash2 className="h-4 w-4" />
								</Button>
							)}
						</div>
						{error ? (
							<p className="text-xs text-destructive">{t(error)}</p>
						) : row.removed ? (
							<p className="text-xs text-muted-foreground">{t("edit.trackerRemoved")}</p>
						) : (
							changed && (
								<p className="truncate text-xs text-muted-foreground" title={row.original ?? ""}>
									{t("edit.trackerWas", { url: row.original ?? "" })}
								</p>
							)
						)}
					</div>
				);
			})}
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="w-fit"
				onClick={() =>
					update((current) => [
						...current,
						{ key: nextKey.current++, original: null, url: "", removed: false },
					])
				}
			>
				<Plus className="h-4 w-4" />
				{t("edit.addTracker")}
			</Button>
		</div>
	);
}
