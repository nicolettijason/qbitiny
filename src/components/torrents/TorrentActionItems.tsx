import type { ComponentType, ReactNode } from "react";
import {
	Eye,
	FastForward,
	Magnet,
	Pause,
	Pencil,
	Play,
	Rewind,
	Trash2,
} from "lucide-react";

import { isForcedState, isStoppedState } from "@/helpers";
import type { Torrent } from "@/types";
import { useTranslation } from "@/i18n";

import {
	TorrentEditItems,
	type EditMenuParts,
	type TorrentEditHandlers,
} from "./TorrentEditItems";

/** Item/separator/shortcut parts of a menu: dropdown or context menu. */
export interface MenuParts extends EditMenuParts {
	Item: ComponentType<{
		onSelect?: (event: Event) => void;
		variant?: "default" | "destructive";
		disabled?: boolean;
		children?: ReactNode;
	}>;
	Shortcut: ComponentType<{ children?: ReactNode }>;
}

export interface TorrentActionHandlers extends TorrentEditHandlers {
	onDetails: (hash: string) => void;
	onCopyMagnet: (torrent: Torrent) => void;
	onPause: (hashes: string[]) => void;
	onResume: (hashes: string[]) => void;
	onForceStart: (hashes: string[], forceStart: boolean) => void;
	onDelete: (hashes: string[], deleteFiles: boolean) => void;
	/** Opens the edit dialog. */
	onEdit: (hashes: string[]) => void;
}

/**
 * Actions on one or several torrents, shared by the row "⋮" menu and the
 * right-click menu so both always offer the same thing.
 */
export function TorrentActionItems({
	targets,
	parts,
	handlers,
}: {
	targets: Torrent[];
	parts: MenuParts;
	handlers: TorrentActionHandlers;
}) {
	const { t } = useTranslation();
	const { Item, Separator, Shortcut } = parts;
	if (targets.length === 0) return null;
	const single = targets.length === 1 ? targets[0] : null;
	const hashes = targets.map((torrent) => torrent.hash);
	const anyActive = targets.some((torrent) => !isStoppedState(torrent.state));
	const anyStopped = targets.some((torrent) => isStoppedState(torrent.state));
	const allForced = targets.every((torrent) => isForcedState(torrent.state));

	return (
		<>
			{single && (
				<>
					<Item onSelect={() => handlers.onDetails(single.hash)}>
						<Eye />
						{t("common.details")}
						<Shortcut>{t("shortcuts.keyEnter")}</Shortcut>
					</Item>
					{single.magnet_uri && (
						<Item onSelect={() => handlers.onCopyMagnet(single)}>
							<Magnet />
							{t("common.copyMagnet")}
						</Item>
					)}
					<Separator />
				</>
			)}
			{anyStopped && (
				<Item onSelect={() => handlers.onResume(hashes)}>
					<Play />
					{t("common.resume")}
					{!anyActive && <Shortcut>{t("shortcuts.keySpace")}</Shortcut>}
				</Item>
			)}
			{anyActive && (
				<Item onSelect={() => handlers.onPause(hashes)}>
					<Pause />
					{t("common.pause")}
					<Shortcut>{t("shortcuts.keySpace")}</Shortcut>
				</Item>
			)}
			<Item onSelect={() => handlers.onForceStart(hashes, !allForced)}>
				{allForced ? <Rewind /> : <FastForward />}
				{allForced ? t("common.disableForceStart") : t("common.forceStart")}
			</Item>
			<Separator />
			<Item onSelect={() => handlers.onEdit(hashes)}>
				<Pencil />
				{t("edit.editItem")}
				<Shortcut>{t("shortcuts.keyE")}</Shortcut>
			</Item>
			<TorrentEditItems targets={targets} parts={parts} handlers={handlers} />
			<Separator />
			<Item onSelect={() => handlers.onDelete(hashes, false)}>
				<Trash2 />
				{t("common.delete")}
				<Shortcut>{t("shortcuts.keyDelete")}</Shortcut>
			</Item>
			<Item
				variant="destructive"
				onSelect={() => handlers.onDelete(hashes, true)}
			>
				<Trash2 />
				{t("common.deleteWithFiles")}
				<Shortcut>{t("shortcuts.keyShiftDelete")}</Shortcut>
			</Item>
		</>
	);
}
