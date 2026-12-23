import type { ComponentType, ReactNode } from "react";
import { Folder, Plus, Tag } from "lucide-react";

import { useCategories, useTags } from "@/hooks/useApi";
import { parseTags } from "@/helpers";
import type { Torrent } from "@/types";
import { useTranslation } from "@/i18n";

type CheckedState = boolean | "indeterminate";

/** Parts of a dropdown or context menu needed by the edit items. */
export interface EditMenuParts {
	Item: ComponentType<{
		onSelect?: (event: Event) => void;
		disabled?: boolean;
		children?: ReactNode;
	}>;
	CheckboxItem: ComponentType<{
		checked?: CheckedState;
		onSelect?: (event: Event) => void;
		children?: ReactNode;
	}>;
	Separator: ComponentType;
	Label: ComponentType<{ className?: string; children?: ReactNode }>;
	Sub: ComponentType<{ children?: ReactNode }>;
	SubTrigger: ComponentType<{ children?: ReactNode }>;
	SubContent: ComponentType<{ className?: string; children?: ReactNode }>;
}

/**
 * Each handler gets the targeted torrents as they were when the menu opened
 * and only changes the ones that do not have the chosen value yet.
 */
export interface TorrentEditHandlers {
	onSetCategory: (targets: Torrent[], category: string) => void;
	onNewCategory: (targets: Torrent[]) => void;
	onToggleTag: (targets: Torrent[], tag: string) => void;
	onNewTag: (targets: Torrent[]) => void;
	onSetAutoManagement: (targets: Torrent[], enable: boolean) => void;
	onSetSequential: (targets: Torrent[], enable: boolean) => void;
}

/** true: every target matches, "indeterminate": only some of them. */
function checkedState(
	targets: Torrent[],
	matches: (torrent: Torrent) => boolean,
): CheckedState {
	const count = targets.filter(matches).length;
	if (count === 0) return false;
	return count === targets.length ? true : "indeterminate";
}

/**
 * Category, tags and download options of one or several torrents. A mixed
 * value shows as "–"; choosing it applies it to all the targets.
 * `flat`: categories and tags as sections instead of sub-menus, for a menu
 * that only edits (a sub-menu does not fit beside it on a phone).
 */
export function TorrentEditItems({
	targets,
	parts: { Item, CheckboxItem, Separator, Label, Sub, SubTrigger, SubContent },
	handlers,
	flat = false,
}: {
	targets: Torrent[];
	parts: EditMenuParts;
	handlers: TorrentEditHandlers;
	flat?: boolean;
}) {
	const { t } = useTranslation();
	const { data: categoryMap } = useCategories();
	const { data: tagList } = useTags();
	if (targets.length === 0) return null;

	// Also list the values of the targets, in case the lists are not loaded
	// yet or out of date.
	const categories = [
		...new Set([
			...Object.keys(categoryMap ?? {}),
			...targets.map((torrent) => torrent.category).filter(Boolean),
		]),
	].sort((a, b) => a.localeCompare(b));
	const tags = [
		...new Set([
			...(tagList ?? []),
			...targets.flatMap((torrent) => parseTags(torrent.tags)),
		]),
	].sort((a, b) => a.localeCompare(b));
	const anyIncomplete = targets.some((torrent) => torrent.progress < 1);
	const autoState = checkedState(targets, (torrent) => torrent.auto_tmm);
	const sequentialState = checkedState(targets, (torrent) => !!torrent.seq_dl);

	const categoryItems = (
		<>
			<CheckboxItem
				checked={checkedState(targets, (torrent) => !torrent.category)}
				onSelect={() => handlers.onSetCategory(targets, "")}
			>
				{t("filters.noCategory")}
			</CheckboxItem>
			{categories.map((category) => (
				<CheckboxItem
					key={category}
					checked={checkedState(
						targets,
						(torrent) => torrent.category === category,
					)}
					onSelect={() => handlers.onSetCategory(targets, category)}
				>
					<span className="truncate">{category}</span>
				</CheckboxItem>
			))}
			{!flat && <Separator />}
			<Item onSelect={() => handlers.onNewCategory(targets)}>
				<Plus />
				{t("edit.newCategory")}
			</Item>
		</>
	);

	const tagItems = (
		<>
			{tags.length === 0 && <Item disabled>{t("edit.noTags")}</Item>}
			{tags.map((tag) => (
				<CheckboxItem
					key={tag}
					checked={checkedState(targets, (torrent) =>
						parseTags(torrent.tags).includes(tag),
					)}
					onSelect={() => handlers.onToggleTag(targets, tag)}
				>
					<span className="truncate">{tag}</span>
				</CheckboxItem>
			))}
			{!flat && <Separator />}
			<Item onSelect={() => handlers.onNewTag(targets)}>
				<Plus />
				{t("edit.newTag")}
			</Item>
		</>
	);

	const sectionLabel = "text-xs font-normal text-muted-foreground";
	const subContent = "max-h-80 overflow-y-auto min-w-48";

	return (
		<>
			{flat ? (
				<>
					<Label className={sectionLabel}>{t("common.category")}</Label>
					{categoryItems}
					<Separator />
					<Label className={sectionLabel}>{t("edit.tags")}</Label>
					{tagItems}
					<Separator />
				</>
			) : (
				<>
					<Sub>
						<SubTrigger>
							<Folder />
							{t("common.category")}
						</SubTrigger>
						<SubContent className={subContent}>{categoryItems}</SubContent>
					</Sub>
					<Sub>
						<SubTrigger>
							<Tag />
							{t("edit.tags")}
						</SubTrigger>
						<SubContent className={subContent}>{tagItems}</SubContent>
					</Sub>
				</>
			)}
			<CheckboxItem
				checked={autoState}
				onSelect={() =>
					handlers.onSetAutoManagement(targets, autoState !== true)
				}
			>
				{t("edit.autoManagement")}
			</CheckboxItem>
			{anyIncomplete && (
				<CheckboxItem
					checked={sequentialState}
					onSelect={() =>
						handlers.onSetSequential(targets, sequentialState !== true)
					}
				>
					{t("edit.sequential")}
				</CheckboxItem>
			)}
		</>
	);
}
