import { useState } from "react";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useStoragePreferences } from "@/hooks/useStoragePreferences";
import { formatSize } from "@/helpers";
import type { Torrent } from "@/types";
import { useTranslation } from "@/i18n";

/** Torrents waiting for a delete confirmation. */
export interface DeleteRequest {
	hashes: string[];
	/** Initial state of the "also delete files" checkbox. */
	deleteFiles: boolean;
}

const MAX_LISTED_NAMES = 5;

interface DeleteTorrentsDialogProps {
	request: DeleteRequest | null;
	torrents: Torrent[] | undefined;
	onCancel: () => void;
	onConfirm: (hashes: string[], deleteFiles: boolean) => void;
}

/**
 * Confirmation shown before any torrent removal. Every delete action of the
 * UI goes through it, so removing data from disk is never a single click.
 */
export function DeleteTorrentsDialog({
	request,
	torrents,
	onCancel,
	onConfirm,
}: DeleteTorrentsDialogProps) {
	return (
		<Dialog open={!!request} onOpenChange={(open) => !open && onCancel()}>
			{request && (
				<DeleteTorrentsDialogContent
					// Remount per request so the checkbox starts from its initial value.
					key={request.hashes.join(",") + request.deleteFiles}
					request={request}
					torrents={torrents}
					onCancel={onCancel}
					onConfirm={onConfirm}
				/>
			)}
		</Dialog>
	);
}

function DeleteTorrentsDialogContent({
	request,
	torrents,
	onCancel,
	onConfirm,
}: DeleteTorrentsDialogProps & { request: DeleteRequest }) {
	const { t, tp } = useTranslation();
	const { sizeUnit } = useStoragePreferences();
	const [deleteFiles, setDeleteFiles] = useState(request.deleteFiles);

	const targets =
		torrents?.filter((torrent) => request.hashes.includes(torrent.hash)) ?? [];
	// Torrents removed meanwhile (e.g. by another client) are not counted.
	const count = torrents ? targets.length : request.hashes.length;
	const totalSize = targets.reduce((acc, torrent) => acc + torrent.size, 0);
	const listed = targets.slice(0, MAX_LISTED_NAMES);
	const hidden = count - listed.length;

	return (
		<DialogContent className="sm:max-w-md">
			<DialogHeader>
				<DialogTitle>{tp("delete.title", count)}</DialogTitle>
				<DialogDescription>{tp("delete.description", count)}</DialogDescription>
			</DialogHeader>

			{listed.length > 0 && (
				<ul className="text-sm space-y-1 rounded-md border bg-muted/40 px-3 py-2 max-h-40 overflow-y-auto">
					{listed.map((torrent) => (
						<li key={torrent.hash} className="truncate" title={torrent.name}>
							{torrent.name}
						</li>
					))}
					{hidden > 0 && (
						<li className="text-muted-foreground">
							{tp("delete.andMore", hidden)}
						</li>
					)}
				</ul>
			)}

			<div className="space-y-2">
				<div className="flex items-start gap-2">
					<Checkbox
						id="delete-files"
						checked={deleteFiles}
						onCheckedChange={(checked) => setDeleteFiles(!!checked)}
						className="mt-0.5"
					/>
					<Label htmlFor="delete-files" className="font-normal leading-snug">
						{t("delete.alsoFiles", { size: formatSize(totalSize, sizeUnit) })}
					</Label>
				</div>
				{deleteFiles && (
					<p className="text-sm text-destructive">{t("delete.filesWarning")}</p>
				)}
			</div>

			<DialogFooter>
				<Button variant="outline" onClick={onCancel} autoFocus>
					{t("common.cancel")}
				</Button>
				<Button
					variant="destructive"
					onClick={() => onConfirm(request.hashes, deleteFiles)}
				>
					<Trash2 className="h-4 w-4" />
					{deleteFiles ? t("common.deleteWithFiles") : t("common.delete")}
				</Button>
			</DialogFooter>
		</DialogContent>
	);
}
