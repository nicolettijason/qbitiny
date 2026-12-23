import { CheckCircle2, TriangleAlert, XCircle } from "lucide-react";

import { formatSize } from "@/helpers";
import { useStoragePreferences } from "@/hooks/useStoragePreferences";
import {
	useTranslation,
	type TFunction,
	type TPluralFunction,
	type TranslationKey,
} from "@/i18n";
import type { Torrent } from "@/types";

import { BOOLEAN_READERS } from "./editForm";
import {
	common,
	readDlLimit,
	readUpLimit,
	SHARE_LIMIT_FIELDS,
	type EditOperation,
	type OperationResult,
} from "./editPlan";
import type { TorrentTrackerPlan } from "./trackers";

const LABELS: Record<EditOperation["kind"], TranslationKey> = {
	name: "common.name",
	category: "common.category",
	tagAdd: "edit.tags",
	tagRemove: "edit.tags",
	autoTMM: "edit.autoManagement",
	savePath: "edit.savePath",
	dlLimit: "edit.dlLimit",
	upLimit: "edit.upLimit",
	shareLimits: "edit.shareLimits",
	sequential: "edit.sequential",
	firstLastPiece: "edit.firstLastPiece",
	superSeeding: "edit.superSeeding",
	trackers: "edit.trackers",
	bulkTrackers: "edit.trackers",
};

const SHARE_LABELS = {
	ratioLimit: "edit.ratioLimit",
	seedingTimeLimit: "edit.seedingTimeLimit",
	inactiveSeedingTimeLimit: "edit.inactiveSeedingTimeLimit",
} as const;

function formatShareLimit(
	value: number,
	minutes: boolean,
	t: TFunction,
	tp: TPluralFunction,
) {
	if (value === -2) return t("edit.limitGlobal");
	if (value === -1) return t("edit.limitNone");
	return minutes ? tp("edit.minutes", value) : String(value);
}

function formatValue(
	operation: EditOperation,
	t: TFunction,
	tp: TPluralFunction,
	sizeUnit: string,
): string {
	switch (operation.kind) {
		case "name":
		case "savePath":
			return operation.value;
		case "category":
			return operation.value || t("filters.noCategory");
		case "tagAdd":
			return `+ ${operation.value}`;
		case "tagRemove":
			return `− ${operation.value}`;
		case "autoTMM":
		case "sequential":
		case "firstLastPiece":
		case "superSeeding":
			return operation.value ? t("edit.on") : t("edit.off");
		case "dlLimit":
		case "upLimit":
			return operation.value > 0
				? `${formatSize(operation.value, sizeUnit)}/s`
				: t("edit.limitNone");
		case "shareLimits":
			return SHARE_LIMIT_FIELDS.filter(
				(field) => operation.value[field] !== undefined,
			)
				.map((field) =>
					t("edit.labelValue", {
						label: t(SHARE_LABELS[field]),
						value: formatShareLimit(
							operation.value[field]!,
							field !== "ratioLimit",
							t,
							tp,
						),
					}),
				)
				.join(", ");
		case "trackers":
			return trackerCounts(operation.value, tp);
		case "bulkTrackers":
			return trackerCounts(
				{
					edited: operation.value.flatMap((item) => item.edited),
					added: operation.value.flatMap((item) => item.added),
					removed: operation.value.flatMap((item) => item.removed),
				},
				tp,
			);
	}
}

function trackerCounts(
	{ edited, added, removed }: { edited: unknown[]; added: unknown[]; removed: unknown[] },
	tp: TPluralFunction,
) {
	return [
		edited.length > 0 && tp("edit.trackersEdited", edited.length),
		added.length > 0 && tp("edit.trackersAdded", added.length),
		removed.length > 0 && tp("edit.trackersRemoved", removed.length),
	]
		.filter(Boolean)
		.join(", ");
}

/** Every URL change, torrent by torrent, with the replacements left out. */
function BulkTrackerDetails({ plans }: { plans: TorrentTrackerPlan[] }) {
	const { t } = useTranslation();
	return (
		<details className="text-xs">
			<summary className="cursor-pointer text-muted-foreground">
				{t("edit.showUrlChanges")}
			</summary>
			<ul className="mt-1 grid gap-2 pl-4">
				{plans.map(({ torrent, edited, removed, added, skipped }) => (
					<li key={torrent.hash} className="grid gap-0.5">
						<span className="truncate font-medium" title={torrent.name}>
							{torrent.name}
						</span>
						<ul className="grid gap-0.5 break-all font-mono text-[11px]">
							{removed.map((url) => (
								<li key={`-${url}`} className="text-muted-foreground line-through">
									{url}
								</li>
							))}
							{edited.map(({ from, to }) => (
								<li key={`${from}>${to}`}>
									<span className="text-muted-foreground">{from}</span> → {to}
								</li>
							))}
							{added.map((url) => (
								<li key={`+${url}`}>+ {url}</li>
							))}
							{skipped.map(({ from, to, reason }) => (
								<li key={`!${from}`} className="text-muted-foreground">
									{t(
										reason === "exists"
											? "edit.skippedExists"
											: "edit.skippedInvalid",
										{ from, to },
									)}
								</li>
							))}
						</ul>
					</li>
				))}
			</ul>
		</details>
	);
}

/** Value before the change, when it means something for the operation. */
function formatBefore(
	operation: EditOperation,
	t: TFunction,
	sizeUnit: string,
): string | null {
	const readers: Partial<
		Record<EditOperation["kind"], (torrent: Torrent) => string>
	> = {
		name: (torrent) => torrent.name,
		category: (torrent) => torrent.category || t("filters.noCategory"),
		savePath: (torrent) => torrent.save_path,
		dlLimit: (torrent) =>
			readDlLimit(torrent) > 0
				? `${formatSize(readDlLimit(torrent), sizeUnit)}/s`
				: t("edit.limitNone"),
		upLimit: (torrent) =>
			readUpLimit(torrent) > 0
				? `${formatSize(readUpLimit(torrent), sizeUnit)}/s`
				: t("edit.limitNone"),
		autoTMM: (torrent) =>
			BOOLEAN_READERS.autoTMM(torrent) ? t("edit.on") : t("edit.off"),
	};
	const read = readers[operation.kind];
	if (!read) return null;
	const before = common(operation.targets, read);
	return before.mixed ? t("edit.mixedShort") : before.value;
}

/** "Request failed: 409 - text" from the API client, made readable. */
function describeError(message: string, t: TFunction): string {
	const match = /^Request failed: (\d+) - ?(.*)$/s.exec(message);
	if (!match) return t("torrents.actionFailed");
	const [, status, body] = match;
	const text = body.trim();
	return text
		? t("edit.errorServerWithText", { status, text })
		: t("edit.errorServer", { status });
}

function OperationLine({ operation }: { operation: EditOperation }) {
	const { t, tp } = useTranslation();
	const { sizeUnit } = useStoragePreferences();
	const before = formatBefore(operation, t, sizeUnit);
	return (
		<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
			<span className="font-medium">{t(LABELS[operation.kind])}</span>
			<span className="min-w-0 break-all">
				{before !== null && (
					<span className="text-muted-foreground">{before} → </span>
				)}
				{formatValue(operation, t, tp, sizeUnit)}
			</span>
			<span className="ml-auto whitespace-nowrap text-xs text-muted-foreground">
				{tp("torrents.count", operation.targets.length)}
			</span>
		</div>
	);
}

/** What the Apply button is about to send, torrent by torrent. */
export function EditReview({
	plan,
	unchangedLabels,
	showTorrents,
}: {
	plan: EditOperation[];
	unchangedLabels: string[];
	showTorrents: boolean;
}) {
	const { t, tp } = useTranslation();
	if (plan.length === 0)
		return <p className="text-sm text-muted-foreground">{t("edit.nothingToChange")}</p>;
	return (
		<div className="grid gap-3">
			<ul className="divide-y rounded-md border text-sm">
				{plan.map((operation, index) => (
					<li key={index} className="grid gap-1 p-3">
						<OperationLine operation={operation} />
						{operation.alreadySet > 0 && (
							<p className="text-xs text-muted-foreground">
								{tp("edit.alreadySet", operation.alreadySet)}
							</p>
						)}
						{operation.warnings.map((warning) => (
							<p key={warning.kind} className="flex items-start gap-1.5 text-xs">
								<TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
								{warning.kind === "movesFiles"
									? tp("edit.warningMovesFiles", warning.count)
									: tp("edit.warningSkippedUrls", warning.count)}
							</p>
						))}
						{operation.kind === "bulkTrackers" ? (
							<BulkTrackerDetails plans={operation.value} />
						) : (
							showTorrents && (
							<details className="text-xs">
								<summary className="cursor-pointer text-muted-foreground">
									{t("edit.showTorrents")}
								</summary>
								<ul className="mt-1 grid gap-0.5 pl-4">
									{operation.targets.map((torrent) => (
										<li key={torrent.hash} className="truncate" title={torrent.name}>
											{torrent.name}
										</li>
									))}
								</ul>
							</details>
							)
						)}
					</li>
				))}
			</ul>
			{unchangedLabels.length > 0 && (
				<p className="text-xs text-muted-foreground">
					{t("edit.unchanged", { fields: unchangedLabels.join(", ") })}
				</p>
			)}
		</div>
	);
}

/** Outcome of each request, shown when at least one failed. */
export function EditResults({ results }: { results: OperationResult[] }) {
	const { t } = useTranslation();
	return (
		<ul className="divide-y rounded-md border text-sm">
			{results.map(({ operation, error, failures }, index) => (
				<li key={index} className="flex gap-2 p-3">
					{error ? (
						<XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
					) : (
						<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-state-seeding" />
					)}
					<div className="grid min-w-0 flex-1 gap-1">
						<OperationLine operation={operation} />
						{failures ? (
							<ul className="grid gap-1 text-xs">
								{failures.map((failure, failureIndex) => (
									<li key={failureIndex} className="break-all text-destructive">
										{t("edit.labelValue", {
											label: failure.name,
											value: describeError(failure.message, t),
										})}
									</li>
								))}
							</ul>
						) : (
							error && (
								<p className="text-xs text-destructive">{describeError(error, t)}</p>
							)
						)}
					</div>
				</li>
			))}
		</ul>
	);
}
