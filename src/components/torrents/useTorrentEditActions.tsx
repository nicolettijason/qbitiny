import { useState, type ReactNode } from "react";

import {
	useCategories,
	useEditTags,
	useSetAutoManagement,
	useSetCategory,
	useToggleSequentialDownload,
} from "@/hooks/useApi";
import { toast } from "@/hooks/use-toast";
import { parseTags } from "@/helpers";
import type { Torrent } from "@/types";
import { useTranslation } from "@/i18n";

import {
	ConfirmEditDialog,
	NameInputDialog,
	type ConfirmEditRequest,
	type NameInputRequest,
} from "./TorrentEditDialogs";
import type { TorrentEditHandlers } from "./TorrentEditItems";

const hashesOf = (torrents: Torrent[]) => torrents.map((torrent) => torrent.hash);

/**
 * Quick edits from the torrent menus. Only the torrents that do not have the
 * chosen value yet are sent to qBittorrent, so nothing else changes. Edits
 * that move files on disk (category or automatic management) are confirmed
 * first. Render `dialogs` once, in a component that stays mounted.
 */
export function useTorrentEditActions(): {
	handlers: TorrentEditHandlers;
	dialogs: ReactNode;
} {
	const { t, tp } = useTranslation();
	const { data: categoryMap } = useCategories();
	const setCategoryMutation = useSetCategory();
	const editTagsMutation = useEditTags();
	const autoMutation = useSetAutoManagement();
	const sequentialMutation = useToggleSequentialDownload();
	const [confirm, setConfirm] = useState<ConfirmEditRequest | null>(null);
	const [nameRequest, setNameRequest] = useState<NameInputRequest | null>(
		null,
	);

	// mutateAsync: each call gets its own message, even when several run at
	// the same time.
	const report = (promise: Promise<unknown>, success: string) =>
		promise.then(
			() => toast.success(success),
			() => toast.error(t("torrents.actionFailed")),
		);

	const setCategory = (
		targets: Torrent[],
		category: string,
		create = false,
	) => {
		const changing = targets.filter((torrent) => torrent.category !== category);
		if (changing.length === 0) return;
		const count = changing.length;
		const apply = () =>
			report(
				setCategoryMutation.mutateAsync({
					hashes: hashesOf(changing),
					category,
					create,
				}),
				category
					? tp("edit.categorySet", count, { category })
					: tp("edit.categoryRemoved", count),
			);
		// With automatic management, the category decides where files are:
		// changing it moves them.
		const managed = changing.filter((torrent) => torrent.auto_tmm).length;
		if (managed === 0) {
			apply();
			return;
		}
		setConfirm({
			title: tp("edit.categoryConfirmTitle", count),
			description: category
				? tp("edit.categoryConfirmDescription", managed, { category })
				: tp("edit.categoryConfirmRemove", managed),
			confirmLabel: t("edit.changeCategory"),
			onConfirm: apply,
		});
	};

	const addTag = (targets: Torrent[], tag: string) => {
		const missing = targets.filter(
			(torrent) => !parseTags(torrent.tags).includes(tag),
		);
		if (missing.length === 0) return;
		report(
			editTagsMutation.mutateAsync({ hashes: hashesOf(missing), add: [tag] }),
			tp("edit.tagAdded", missing.length, { tag }),
		);
	};

	const handlers: TorrentEditHandlers = {
		onSetCategory: (targets, category) => setCategory(targets, category),

		onNewCategory: (targets) =>
			setNameRequest({
				title: t("edit.newCategoryTitle"),
				description: tp("edit.newCategoryDescription", targets.length),
				submitLabel: t("edit.createCategory"),
				onSubmit: (name) =>
					setCategory(
						targets,
						name,
						!(categoryMap && Object.hasOwn(categoryMap, name)),
					),
			}),

		// Present on every target: removed from all. Otherwise added to the
		// ones that do not have it.
		onToggleTag: (targets, tag) => {
			const holders = targets.filter((torrent) =>
				parseTags(torrent.tags).includes(tag),
			);
			if (holders.length < targets.length) {
				addTag(targets, tag);
				return;
			}
			report(
				editTagsMutation.mutateAsync({
					hashes: hashesOf(holders),
					remove: [tag],
				}),
				tp("edit.tagRemoved", holders.length, { tag }),
			);
		},

		onNewTag: (targets) =>
			setNameRequest({
				title: t("edit.newTagTitle"),
				description: tp("edit.newTagDescription", targets.length),
				submitLabel: t("edit.createTag"),
				// qBittorrent splits the tag list on commas.
				validate: (name) => (name.includes(",") ? t("edit.tagCommaError") : null),
				onSubmit: (name) => addTag(targets, name),
			}),

		onSetAutoManagement: (targets, enable) => {
			const changing = targets.filter((torrent) => torrent.auto_tmm !== enable);
			if (changing.length === 0) return;
			const count = changing.length;
			const apply = () =>
				report(
					autoMutation.mutateAsync({ hashes: hashesOf(changing), enable }),
					tp(enable ? "edit.autoEnabled" : "edit.autoDisabled", count),
				);
			if (!enable) {
				apply();
				return;
			}
			setConfirm({
				title: tp("edit.autoConfirmTitle", count),
				description: tp("edit.autoConfirmDescription", count),
				confirmLabel: t("edit.turnOn"),
				onConfirm: apply,
			});
		},

		// The API only flips the setting: never send a torrent that already
		// has the wanted value, nor a second toggle before the list shows the
		// result of the first one.
		onSetSequential: (targets, enable) => {
			if (sequentialMutation.isPending) return;
			const changing = targets.filter((torrent) => !!torrent.seq_dl !== enable);
			if (changing.length === 0) return;
			report(
				sequentialMutation.mutateAsync(hashesOf(changing)),
				tp(
					enable ? "edit.sequentialEnabled" : "edit.sequentialDisabled",
					changing.length,
				),
			);
		},
	};

	const dialogs = (
		<>
			<ConfirmEditDialog request={confirm} onClose={() => setConfirm(null)} />
			<NameInputDialog
				request={nameRequest}
				onClose={() => setNameRequest(null)}
			/>
		</>
	);

	return { handlers, dialogs };
}
