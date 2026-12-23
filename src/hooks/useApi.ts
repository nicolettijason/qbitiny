import {
	useMutation,
	useQueries,
	useQuery,
	useQueryClient,
	type QueryClient,
} from "@tanstack/react-query";
import { qbitClient } from "@/lib/api";
import type {
	AddTorrentOptions,
	LogEntry,
	Preferences,
	Torrent,
	TorrentTracker,
} from "@/types";

export function useAppVersion() {
	return useQuery({
		queryKey: ["app", "version"],
		queryFn: () => qbitClient.getAppVersion(),
		enabled: !!qbitClient.isConfigured(),
	});
}

export function useAltSpeedLimits() {
	return useQuery({
		queryKey: ["transfer", "altSpeedLimits"],
		queryFn: () => qbitClient.getAltSpeedLimitsEnabled(),
		enabled: !!qbitClient.isConfigured(),
		// Can also be toggled from qBittorrent itself or its scheduler.
		refetchInterval: 10000,
	});
}

export function useToggleAltSpeedLimits() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: () => qbitClient.toggleAltSpeedLimits(),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["transfer"] });
		},
	});
}

export function useTransferInfo(enableBackgroundRefetch = false) {
	return useQuery({
		queryKey: ["transfer", "info"],
		queryFn: () => qbitClient.getTransferInfo(),
		enabled: !!qbitClient.isConfigured(),
		refetchInterval: 3000,
		refetchIntervalInBackground: enableBackgroundRefetch,
	});
}

// Torrent list kept in sync through /sync/maindata: each poll only transfers
// what changed since the previous response id (rid). Shared by every
// useTorrents() consumer; the server sends a full update whenever the rid
// is 0 or unknown (e.g. new session), so a stale rid is harmless.
const torrentSync = { rid: 0, torrents: new Map<string, Torrent>() };
let pendingSync: Promise<unknown> = Promise.resolve();

/** Forgets the synced list (logout, lost session): the next sync is full. */
export function resetTorrentSync() {
	torrentSync.rid = 0;
	torrentSync.torrents = new Map();
}

// Syncs run one after another so that each one starts from the latest rid.
function syncTorrents(): Promise<Torrent[]> {
	const next = pendingSync.catch(() => {}).then(applyNextSync);
	pendingSync = next;
	return next;
}

async function applyNextSync(): Promise<Torrent[]> {
	try {
		const data = await qbitClient.getMainData(torrentSync.rid);
		if (data.full_update) torrentSync.torrents = new Map();
		for (const [hash, changes] of Object.entries(data.torrents ?? {})) {
			const previous = torrentSync.torrents.get(hash);
			torrentSync.torrents.set(hash, { ...previous, ...changes, hash } as Torrent);
		}
		data.torrents_removed?.forEach((hash) => torrentSync.torrents.delete(hash));
		torrentSync.rid = data.rid;
	} catch (error) {
		torrentSync.rid = 0;
		throw error;
	}
	return Array.from(torrentSync.torrents.values());
}

export function useTorrents() {
	return useQuery({
		queryKey: ["torrents"],
		queryFn: syncTorrents,
		enabled: !!qbitClient.isConfigured(),
		refetchInterval: 5000,
	});
}

/**
 * `isDownloading`: refresh the files every 5 s while the torrent is not
 * finished, plus until the wanted files are seen at 100 % (last refresh
 * once it completes).
 */
export function useTorrentFiles(
	hash: string | null,
	isEnabled = true,
	isDownloading = false,
) {
	return useQuery({
		queryKey: ["torrent", hash, "files"],
		queryFn: () =>
			hash ? qbitClient.getTorrentFiles(hash) : Promise.resolve([]),
		enabled: isEnabled && !!hash,
		refetchInterval: (query) =>
			isDownloading ||
			query.state.data?.some((file) => file.priority > 0 && file.progress < 1)
				? 5000
				: false,
	});
}

export function useTorrentTrackers(hash: string, isEnabled = true) {
	return useQuery({
		queryKey: ["torrent", hash, "trackers"],
		queryFn: () => qbitClient.getTorrentTrackers(hash),
		enabled: isEnabled && !!hash && !!qbitClient.isConfigured(),
		refetchInterval: 5000,
	});
}

// Trackers of many torrents: one request per torrent, at most 4 at a time
// so that a large selection does not flood qBittorrent.
const MAX_TRACKER_REQUESTS = 4;
let runningTrackerRequests = 0;
const waitingTrackerRequests: (() => void)[] = [];

async function fetchTrackersLimited(hash: string): Promise<TorrentTracker[]> {
	if (runningTrackerRequests >= MAX_TRACKER_REQUESTS)
		await new Promise<void>((resolve) => waitingTrackerRequests.push(resolve));
	runningTrackerRequests++;
	try {
		return await qbitClient.getTorrentTrackers(hash);
	} finally {
		runningTrackerRequests--;
		waitingTrackerRequests.shift()?.();
	}
}

const trackersQuery = (hash: string) => ({
	queryKey: ["torrent", hash, "trackers"],
	queryFn: () => fetchTrackersLimited(hash),
});

/**
 * Trackers of several torrents, loaded only while `isEnabled`. `byHash`
 * holds the ones received so far.
 */
export function useTorrentsTrackers(hashes: string[], isEnabled: boolean) {
	return useQueries({
		queries: hashes.map((hash) => ({
			...trackersQuery(hash),
			enabled: isEnabled && !!qbitClient.isConfigured(),
			staleTime: 30_000,
		})),
		combine: (results) => {
			const byHash = new Map<string, TorrentTracker[]>();
			results.forEach((result, index) => {
				if (result.data) byHash.set(hashes[index], result.data);
			});
			return {
				byHash,
				loaded: byHash.size,
				failed: results.filter((result) => result.isError).length,
			};
		},
	});
}

/** Reloads the trackers of these torrents, then returns them by hash. */
export async function refreshTorrentsTrackers(
	queryClient: QueryClient,
	hashes: string[],
): Promise<Map<string, TorrentTracker[]>> {
	const lists = await Promise.all(
		hashes.map((hash) =>
			queryClient.fetchQuery({ ...trackersQuery(hash), staleTime: 0 }),
		),
	);
	return new Map(hashes.map((hash, index) => [hash, lists[index]]));
}

export function useTorrentPeers(hash: string, isEnabled = true) {
	return useQuery({
		queryKey: ["torrent", hash, "peers"],
		queryFn: () => qbitClient.getTorrentPeers(hash),
		enabled: isEnabled && !!hash && !!qbitClient.isConfigured(),
		refetchInterval: 5000,
	});
}

export function useAddTorrents() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({
			urls = [],
			files = [],
			...options
		}: { urls?: string[]; files?: File[] } & AddTorrentOptions) =>
			qbitClient.addTorrents(urls, files, options),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
			queryClient.invalidateQueries({ queryKey: ["categories"] });
		},
	});
}

export function useCategories() {
	return useQuery({
		queryKey: ["categories"],
		queryFn: () => qbitClient.getCategories(),
		enabled: !!qbitClient.isConfigured(),
		staleTime: 60_000,
	});
}

/** qBittorrent preferences, for defaults shown outside the settings. */
export function useServerPreferences() {
	return useQuery({
		queryKey: ["preferences"],
		queryFn: () => qbitClient.getPreferences() as Promise<Partial<Preferences>>,
		enabled: !!qbitClient.isConfigured(),
		staleTime: 60_000,
	});
}

export function useDeleteTorrents() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({
			hashes,
			deleteFiles,
		}: {
			hashes: string[];
			deleteFiles?: boolean;
		}) => qbitClient.deleteTorrents(hashes, deleteFiles),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
		},
	});
}

export function useSetFilePriority() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({
			hash,
			id,
			priority,
		}: {
			hash: string;
			id: string;
			priority: number;
		}) => qbitClient.setFilePriority(hash, id, priority),
		onSuccess: (_data, variables) => {
			queryClient.invalidateQueries({
				queryKey: ["torrent", variables.hash, "files"],
			});
		},
	});
}

export function usePauseTorrents() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (hashes: string[]) => qbitClient.pauseTorrents(hashes),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
		},
	});
}

export function useResumeTorrents() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (hashes: string[]) => qbitClient.resumeTorrents(hashes),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
		},
	});
}

export function useSetForceStart() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({
			hashes,
			forceStart,
		}: {
			hashes: string[];
			forceStart: boolean;
		}) => qbitClient.setForceStart(hashes, forceStart),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
		},
	});
}

export function useTags() {
	return useQuery({
		queryKey: ["tags"],
		queryFn: () => qbitClient.getTags(),
		enabled: !!qbitClient.isConfigured(),
		staleTime: 60_000,
	});
}

/** `create`: the category does not exist yet, create it first. */
export function useSetCategory() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({
			hashes,
			category,
			create = false,
		}: {
			hashes: string[];
			category: string;
			create?: boolean;
		}) => {
			if (create) await qbitClient.createCategory(category);
			await qbitClient.setCategory(hashes, category);
		},
		// Also on error: the category may have been created before setCategory
		// failed.
		onSettled: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
			queryClient.invalidateQueries({ queryKey: ["categories"] });
		},
	});
}

export function useEditTags() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({
			hashes,
			add = [],
			remove = [],
		}: {
			hashes: string[];
			add?: string[];
			remove?: string[];
		}) => {
			if (add.length > 0) await qbitClient.addTags(hashes, add);
			if (remove.length > 0) await qbitClient.removeTags(hashes, remove);
		},
		onSettled: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
			queryClient.invalidateQueries({ queryKey: ["tags"] });
		},
	});
}

export function useSetAutoManagement() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({ hashes, enable }: { hashes: string[]; enable: boolean }) =>
			qbitClient.setAutoManagement(hashes, enable),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["torrents"] });
		},
	});
}

/**
 * Only pass the torrents that must change: each one is flipped. Stays
 * pending until the list is synced again, so that the next toggle is based
 * on the new values.
 */
export function useToggleSequentialDownload() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (hashes: string[]) =>
			qbitClient.toggleSequentialDownload(hashes),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["torrents"] }),
	});
}

/**
 * Feeds and their articles. A feed that was just added is fetched by
 * qBittorrent in the background: poll quickly until none is loading.
 */
export function useRSSFeeds() {
	return useQuery({
		queryKey: ["rss", "feeds"],
		queryFn: () => qbitClient.getRSSFeeds(),
		enabled: !!qbitClient.isConfigured(),
		refetchInterval: (query) =>
			query.state.data?.some((feed) => feed.isLoading) ? 2000 : 60_000,
	});
}

export function useMarkRSSAsRead() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({
			itemPath,
			articleId,
		}: {
			itemPath: string;
			articleId?: string;
		}) => qbitClient.markRSSAsRead(itemPath, articleId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["rss"] });
		},
	});
}

export function useAddRSSFeed() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (url: string) => qbitClient.addRSSFeed(url),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["rss"] });
		},
	});
}

export function useRemoveRSSFeed() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (path: string) => qbitClient.removeRSSItem(path),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["rss"] });
		},
	});
}

/** Log entries kept while the Logs view is open (the view shows 100). */
const MAX_LOG_ENTRIES = 1000;

/**
 * Only the entries newer than the last one received are fetched at each
 * poll. The cache is dropped when the Logs view is left (gcTime 0), so
 * reopening it starts over, e.g. after qBittorrent restarted and its log
 * ids began again from 0.
 */
export function useLogs() {
	const queryClient = useQueryClient();
	return useQuery({
		queryKey: ["logs"],
		queryFn: async () => {
			const previous = queryClient.getQueryData<LogEntry[]>(["logs"]) ?? [];
			const lastId = previous.length > 0 ? previous[previous.length - 1].id : -1;
			const fresh = await qbitClient.getLogs(true, lastId);
			if (fresh.length === 0) return previous;
			return [...previous, ...fresh].slice(-MAX_LOG_ENTRIES);
		},
		enabled: !!qbitClient.isConfigured(),
		refetchInterval: 5000,
		gcTime: 0,
	});
}

export function useSearchPlugins() {
	return useQuery({
		queryKey: ["searchPlugins"],
		queryFn: () => qbitClient.searchPlugins(),
		enabled: !!qbitClient.isConfigured(),
		staleTime: 5 * 60_000,
	});
}
