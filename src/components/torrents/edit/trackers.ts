import type { Torrent, TorrentTracker } from "@/types";

/** DHT, PeX and LSD are listed with the trackers but cannot be edited. */
export const isPseudoTracker = (url: string) => /^\*\* \[.+\] \*\*$/.test(url);

const TRACKER_PROTOCOLS = ["http:", "https:", "udp:", "ws:", "wss:"];

export function isValidTrackerUrl(url: string): boolean {
	try {
		return TRACKER_PROTOCOLS.includes(new URL(url).protocol);
	} catch {
		return false;
	}
}

/** Tracker changes for several torrents at once. Empty strings = not used. */
export interface BulkTrackerChanges {
	/** Text to look for in the URLs, replaced by `replace`. */
	find: string;
	replace: string;
	/** URLs added to every torrent that does not have them. */
	add: string[];
	/** Every URL containing this text is removed. */
	remove: string;
}

export const isBulkTrackerChangesEmpty = (changes: BulkTrackerChanges) =>
	!changes.find && !changes.remove && changes.add.length === 0;

/** What the bulk changes do to one torrent. */
export interface TorrentTrackerPlan {
	torrent: Torrent;
	edited: { from: string; to: string }[];
	removed: string[];
	added: string[];
	/** Replacements left out: the URL is already there, or not valid. */
	skipped: { from: string; to: string; reason: "exists" | "invalid" }[];
}

export const hasTrackerChanges = (plan: TorrentTrackerPlan) =>
	plan.edited.length + plan.removed.length + plan.added.length > 0;

/**
 * Removals first, then replacements in what is left, then additions. A
 * replacement whose result the torrent already has (or would get from an
 * earlier replacement) is skipped: qBittorrent would refuse it.
 */
export function planTorrentTrackers(
	torrent: Torrent,
	trackers: TorrentTracker[],
	changes: BulkTrackerChanges,
): TorrentTrackerPlan {
	const urls = trackers
		.map((tracker) => tracker.url)
		.filter((url) => !isPseudoTracker(url));
	const removed = changes.remove
		? urls.filter((url) => url.includes(changes.remove))
		: [];
	const kept = urls.filter((url) => !removed.includes(url));
	const final = new Set(kept);
	const edited: TorrentTrackerPlan["edited"] = [];
	const skipped: TorrentTrackerPlan["skipped"] = [];

	if (changes.find)
		for (const from of kept) {
			if (!from.includes(changes.find)) continue;
			const to = from.split(changes.find).join(changes.replace);
			if (to === from) continue;
			if (!isValidTrackerUrl(to)) {
				skipped.push({ from, to, reason: "invalid" });
				continue;
			}
			if (final.has(to)) {
				skipped.push({ from, to, reason: "exists" });
				continue;
			}
			final.delete(from);
			final.add(to);
			edited.push({ from, to });
		}

	const added: string[] = [];
	for (const url of changes.add)
		if (!final.has(url)) {
			final.add(url);
			added.push(url);
		}

	return { torrent, edited, removed, added, skipped };
}
