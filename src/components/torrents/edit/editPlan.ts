import { parseTags } from "@/helpers";
import { qbitClient } from "@/lib/api";
import type { ShareLimits, Torrent, TorrentTracker } from "@/types";

import {
	hasTrackerChanges,
	planTorrentTrackers,
	type BulkTrackerChanges,
	type TorrentTrackerPlan,
} from "./trackers";

/** Changes to a torrent's trackers (one torrent only). */
export interface TrackerChanges {
	edited: { from: string; to: string }[];
	added: string[];
	removed: string[];
}

/**
 * What the user changed in the edit dialog. A missing key means "leave as
 * it is": nothing is ever sent for it.
 */
export interface EditChanges {
	/** One torrent only. */
	name?: string;
	/** "" removes the category. */
	category?: string;
	/** Per tag: true = every torrent gets it, false = none keeps it. */
	tags?: Record<string, boolean>;
	autoTMM?: boolean;
	/** Only offered while automatic management is off (it moves the files). */
	savePath?: string;
	/** Bytes per second, 0 = no limit. */
	dlLimit?: number;
	upLimit?: number;
	/** -2 = global limit, -1 = no limit; times in minutes. */
	ratioLimit?: number;
	seedingTimeLimit?: number;
	inactiveSeedingTimeLimit?: number;
	sequential?: boolean;
	firstLastPiece?: boolean;
	superSeeding?: boolean;
	/** One torrent only. */
	trackers?: TrackerChanges;
	/** Several torrents: needs the trackers of each one (see buildEditPlan). */
	bulkTrackers?: BulkTrackerChanges;
}

export type ShareLimitField =
	| "ratioLimit"
	| "seedingTimeLimit"
	| "inactiveSeedingTimeLimit";

export const SHARE_LIMIT_FIELDS: ShareLimitField[] = [
	"ratioLimit",
	"seedingTimeLimit",
	"inactiveSeedingTimeLimit",
];

/**
 * To confirm: files moved on disk for `count` torrents, or `count`
 * tracker replacements left out (URL already there or not valid).
 */
export interface EditWarning {
	kind: "movesFiles" | "skippedUrls";
	count: number;
}

export type EditOperation =
	| Op<"name", string>
	| Op<"category", string>
	| Op<"tagAdd", string>
	| Op<"tagRemove", string>
	| Op<"autoTMM", boolean>
	| Op<"savePath", string>
	| Op<"dlLimit", number>
	| Op<"upLimit", number>
	| Op<"shareLimits", Partial<ShareLimits>>
	| Op<"sequential", boolean>
	| Op<"firstLastPiece", boolean>
	| Op<"superSeeding", boolean>
	| Op<"trackers", TrackerChanges>
	| Op<"bulkTrackers", TorrentTrackerPlan[]>;

interface Op<K extends string, V> {
	kind: K;
	/** The new value (for tags: the tag). */
	value: V;
	/** Torrents that will change: the others already have the value. */
	targets: Torrent[];
	alreadySet: number;
	warnings: EditWarning[];
	run: () => Promise<void>;
}

/** Same value on every torrent, or "mixed". */
export type Common<V> = { mixed: false; value: V } | { mixed: true };

export function common<V>(
	torrents: Torrent[],
	read: (torrent: Torrent) => V,
	equals: (a: V, b: V) => boolean = Object.is,
): Common<V> {
	if (torrents.length === 0) return { mixed: true };
	const first = read(torrents[0]);
	return torrents.every((torrent) => equals(read(torrent), first))
		? { mixed: false, value: first }
		: { mixed: true };
}

/** Current speed limits: qBittorrent sends 0 or -1 for "no limit". */
export const readDlLimit = (torrent: Torrent) => Math.max(0, torrent.dl_limit);
export const readUpLimit = (torrent: Torrent) => Math.max(0, torrent.up_limit);

/** The inactive seeding limit only exists since qBittorrent 4.6: -2 before. */
export const readShareLimits = (torrent: Torrent): ShareLimits => ({
	ratioLimit: torrent.ratio_limit,
	seedingTimeLimit: torrent.seeding_time_limit,
	inactiveSeedingTimeLimit: torrent.inactive_seeding_time_limit ?? -2,
});

export const isTrackerChangesEmpty = (changes: TrackerChanges) =>
	changes.edited.length + changes.added.length + changes.removed.length === 0;

const hashesOf = (torrents: Torrent[]) => torrents.map((torrent) => torrent.hash);

/**
 * The requests to send, in order, and what each one changes. The review
 * step shows this plan and the Apply button runs it: what is shown is
 * exactly what is sent. Torrents that already have a value are left out,
 * which matters for sequential download and first/last pieces: the API
 * can only flip them.
 */
export function buildEditPlan(
	targets: Torrent[],
	changes: EditChanges,
	/** Trackers of every target, needed for bulkTrackers. */
	trackersByHash?: Map<string, TorrentTracker[]>,
): EditOperation[] {
	const plan: EditOperation[] = [];

	function add<K extends EditOperation["kind"], V>(
		kind: K,
		value: V,
		changing: (torrent: Torrent) => boolean,
		run: (torrents: Torrent[]) => Promise<void>,
		warnings: (torrents: Torrent[]) => EditWarning[] = () => [],
	) {
		const torrents = targets.filter(changing);
		if (torrents.length === 0) return;
		plan.push({
			kind,
			value,
			targets: torrents,
			alreadySet: targets.length - torrents.length,
			warnings: warnings(torrents),
			run: () => run(torrents),
		} as unknown as EditOperation);
	}

	const autoOp = (enable: boolean) =>
		add(
			"autoTMM",
			enable,
			(torrent) => torrent.auto_tmm !== enable,
			(torrents) => qbitClient.setAutoManagement(hashesOf(torrents), enable),
			// Turned on: the files go to the folder of the category.
			(torrents) => (enable ? [{ kind: "movesFiles", count: torrents.length }] : []),
		);

	// Turning automatic management off first, so that a category change in
	// the same edit does not move the files.
	if (changes.autoTMM === false) autoOp(false);

	if (changes.category !== undefined) {
		const category = changes.category;
		const managedAfter = (torrent: Torrent) =>
			changes.autoTMM ?? torrent.auto_tmm;
		add(
			"category",
			category,
			(torrent) => torrent.category !== category,
			async (torrents) => {
				// Already existing is not an error (see createCategory).
				if (category) await qbitClient.createCategory(category);
				await qbitClient.setCategory(hashesOf(torrents), category);
			},
			(torrents) => {
				const count = torrents.filter(managedAfter).length;
				return count > 0 ? [{ kind: "movesFiles", count }] : [];
			},
		);
	}

	if (changes.autoTMM === true) autoOp(true);

	if (changes.savePath !== undefined) {
		const path = changes.savePath;
		add(
			"savePath",
			path,
			(torrent) => torrent.save_path !== path,
			(torrents) => qbitClient.setLocation(hashesOf(torrents), path),
			(torrents) => [{ kind: "movesFiles", count: torrents.length }],
		);
	}

	if (changes.name !== undefined) {
		const name = changes.name;
		add(
			"name",
			name,
			(torrent) => torrent.name !== name,
			(torrents) => qbitClient.renameTorrent(torrents[0].hash, name),
		);
	}

	for (const [tag, wanted] of Object.entries(changes.tags ?? {})) {
		const has = (torrent: Torrent) => parseTags(torrent.tags).includes(tag);
		if (wanted)
			add(
				"tagAdd",
				tag,
				(torrent) => !has(torrent),
				(torrents) => qbitClient.addTags(hashesOf(torrents), [tag]),
			);
		else
			add("tagRemove", tag, has, (torrents) =>
				qbitClient.removeTags(hashesOf(torrents), [tag]),
			);
	}

	if (changes.dlLimit !== undefined) {
		const limit = changes.dlLimit;
		add(
			"dlLimit",
			limit,
			(torrent) => readDlLimit(torrent) !== limit,
			(torrents) => qbitClient.setDownloadLimit(hashesOf(torrents), limit),
		);
	}
	if (changes.upLimit !== undefined) {
		const limit = changes.upLimit;
		add(
			"upLimit",
			limit,
			(torrent) => readUpLimit(torrent) !== limit,
			(torrents) => qbitClient.setUploadLimit(hashesOf(torrents), limit),
		);
	}

	// The three share limits are sent together: each torrent keeps its own
	// value for the ones that were not changed, so the torrents are sent in
	// groups having the same resulting limits.
	const shareChanges: Partial<ShareLimits> = {};
	for (const field of SHARE_LIMIT_FIELDS)
		if (changes[field] !== undefined) shareChanges[field] = changes[field];
	if (Object.keys(shareChanges).length > 0) {
		const result = (torrent: Torrent): ShareLimits => ({
			...readShareLimits(torrent),
			...shareChanges,
		});
		add(
			"shareLimits",
			shareChanges,
			(torrent) =>
				SHARE_LIMIT_FIELDS.some(
					(field) => readShareLimits(torrent)[field] !== result(torrent)[field],
				),
			async (torrents) => {
				const groups = new Map<string, { limits: ShareLimits; hashes: string[] }>();
				for (const torrent of torrents) {
					const limits = result(torrent);
					const key = JSON.stringify(limits);
					const group = groups.get(key) ?? { limits, hashes: [] };
					group.hashes.push(torrent.hash);
					groups.set(key, group);
				}
				for (const { limits, hashes } of groups.values())
					await qbitClient.setShareLimits(hashes, limits);
			},
		);
	}

	if (changes.sequential !== undefined) {
		const enable = changes.sequential;
		add(
			"sequential",
			enable,
			(torrent) => !!torrent.seq_dl !== enable,
			(torrents) => qbitClient.toggleSequentialDownload(hashesOf(torrents)),
		);
	}
	if (changes.firstLastPiece !== undefined) {
		const enable = changes.firstLastPiece;
		add(
			"firstLastPiece",
			enable,
			(torrent) => !!torrent.f_l_piece_prio !== enable,
			(torrents) => qbitClient.toggleFirstLastPiecePrio(hashesOf(torrents)),
		);
	}
	if (changes.superSeeding !== undefined) {
		const enable = changes.superSeeding;
		add(
			"superSeeding",
			enable,
			(torrent) => !!torrent.super_seeding !== enable,
			(torrents) => qbitClient.setSuperSeeding(hashesOf(torrents), enable),
		);
	}

	if (changes.trackers && !isTrackerChangesEmpty(changes.trackers)) {
		const trackers = changes.trackers;
		add(
			"trackers",
			trackers,
			() => true,
			async ([torrent]) => {
				// editTracker refuses a new URL that the torrent still has: the
				// removals go first, and an edit to the old URL of another edit
				// (a swap) is sent as a removal and an addition (its tier is
				// then lost).
				const oldUrls = new Set(trackers.edited.map((edit) => edit.from));
				const chained = trackers.edited.filter((edit) => oldUrls.has(edit.to));
				const direct = trackers.edited.filter((edit) => !chained.includes(edit));
				const removed = [...trackers.removed, ...chained.map((edit) => edit.from)];
				const added = [...trackers.added, ...chained.map((edit) => edit.to)];
				if (removed.length > 0)
					await qbitClient.removeTrackers(torrent.hash, removed);
				for (const { from, to } of direct)
					await qbitClient.editTracker(torrent.hash, from, to);
				if (added.length > 0) await qbitClient.addTrackers(torrent.hash, added);
			},
		);
	}

	if (changes.bulkTrackers && trackersByHash) {
		const bulk = changes.bulkTrackers;
		const plans = targets.map((torrent) =>
			planTorrentTrackers(torrent, trackersByHash.get(torrent.hash) ?? [], bulk),
		);
		const changing = plans.filter(hasTrackerChanges);
		const changingHashes = new Set(changing.map((item) => item.torrent.hash));
		const skipped = plans.reduce((sum, item) => sum + item.skipped.length, 0);
		add(
			"bulkTrackers",
			changing,
			(torrent) => changingHashes.has(torrent.hash),
			async () => {
				// One torrent after the other; a failure does not stop the others.
				const failures: TorrentFailure[] = [];
				for (const { torrent, edited, removed, added } of changing) {
					try {
						if (removed.length > 0)
							await qbitClient.removeTrackers(torrent.hash, removed);
						for (const { from, to } of edited)
							await qbitClient.editTracker(torrent.hash, from, to);
						if (added.length > 0) await qbitClient.addTrackers(torrent.hash, added);
					} catch (error) {
						failures.push({
							name: torrent.name,
							message: error instanceof Error ? error.message : String(error),
						});
					}
				}
				if (failures.length > 0) throw new PartialFailure(failures);
			},
			() => (skipped > 0 ? [{ kind: "skippedUrls", count: skipped }] : []),
		);
	}

	return plan;
}

export interface TorrentFailure {
	name: string;
	message: string;
}

/** An operation done torrent by torrent, where some of them failed. */
export class PartialFailure extends Error {
	failures: TorrentFailure[];

	constructor(failures: TorrentFailure[]) {
		super("Some torrents failed");
		this.failures = failures;
	}
}

export interface OperationResult {
	operation: EditOperation;
	error?: string;
	/** For an operation done torrent by torrent: the ones that failed. */
	failures?: TorrentFailure[];
}

/** Runs the plan in order; a failed request does not stop the next ones. */
export async function runEditPlan(
	plan: EditOperation[],
): Promise<OperationResult[]> {
	const results: OperationResult[] = [];
	for (const operation of plan) {
		try {
			await operation.run();
			results.push({ operation });
		} catch (error) {
			results.push({
				operation,
				error: error instanceof Error ? error.message : String(error),
				failures: error instanceof PartialFailure ? error.failures : undefined,
			});
		}
	}
	return results;
}
