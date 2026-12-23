import type {
	Torrent,
	TorrentFile,
	TorrentTracker,
	RSSFeed,
	SearchResult,
	LogEntry,
	MainData,
	TransferInfo,
	TorrentPeersResponse,
	AddTorrentOptions,
	ShareLimits,
	TorrentCategory,
} from "@/types";
import { LogType } from "@/types";
import { parseTags } from "@/helpers";

class DemoQBittorrentClient {
	private isLoggedIn = false;
	private username = "";

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	setCredentials(username: string, _password?: string) {
		this.username = username;
	}

	getUsername() {
		return this.username;
	}

	isConfigured(): boolean {
		return true;
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	onAuthLost(_listener: () => void) {
		return () => {};
	}

	async login(): Promise<boolean> {
		this.isLoggedIn = true;
		return true;
	}

	async checkSession(): Promise<boolean> {
		return this.isLoggedIn;
	}

	async checkAuthBypass(): Promise<boolean> {
		return false;
	}

	async logout(): Promise<void> {
		this.isLoggedIn = false;
	}

	async getAppVersion(): Promise<string> {
		return "v5.0.1";
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async getAppConfig(): Promise<{ webuiPort: number; locale: string }> {
		return { webuiPort: 8080, locale: "en" };
	}

	async getPreferences(): Promise<Record<string, unknown>> {
		return { locale: "en", save_path: "/downloads", auto_tmm_enabled: false };
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async setPreferences(_prefs: Record<string, unknown>): Promise<void> {}

	async revertToDefaultWebUI(): Promise<void> {}

	private altSpeedLimitsEnabled = false;

	async getAltSpeedLimitsEnabled(): Promise<boolean> {
		return this.altSpeedLimitsEnabled;
	}

	async toggleAltSpeedLimits(): Promise<void> {
		this.altSpeedLimitsEnabled = !this.altSpeedLimitsEnabled;
	}

	async getTransferInfo(): Promise<TransferInfo> {
		return {
			connection_status: "connected",
			dht_nodes: 42,
			dl_info_data: 156_789_012_345,
			dl_info_speed: 2_345_678,
			dl_rate_limit: 0,
			up_info_data: 89_012_345_678,
			up_info_speed: 567_890,
			up_rate_limit: 0,
		};
	}

	// Always answers with a full update. Edits made in the UI (category,
	// tags…) are kept in memory until the page is reloaded.
	async getMainData(_rid: number): Promise<MainData> {
		return {
			rid: _rid + 1,
			full_update: true,
			torrents: Object.fromEntries(
				this.currentTorrents().map((torrent) => [torrent.hash, torrent]),
			),
		};
	}

	private edits = new Map<string, Partial<Torrent>>();

	private currentTorrents(): Torrent[] {
		return this.demoTorrents().map((torrent) => ({
			...torrent,
			...this.edits.get(torrent.hash),
		}));
	}

	private editTorrents(
		hashes: string[],
		change: (torrent: Torrent) => Partial<Torrent>,
	) {
		for (const torrent of this.currentTorrents()) {
			if (!hashes.includes(torrent.hash)) continue;
			const previous = this.edits.get(torrent.hash);
			this.edits.set(torrent.hash, { ...previous, ...change(torrent) });
		}
	}

	private demoTorrents(): Torrent[] {
		const now = Math.floor(Date.now() / 1000);
		return [
			{
				added_on: now - 86400 * 3,
				amount_left: 0,
				auto_tmm: true,
				category: "Movies",
				completed: 100,
				completion_on: now - 86400,
				content_path: "/downloads/ubuntu-24.04-desktop-amd64.iso",
				dl_limit: 0,
				dlspeed: 0,
				dl_speed_avg: 5000000,
				download_path: "",
				eta: 0,
				f_l_piece_prio: false,
				force_start: false,
				hash: "abc123def456789",
				inactive_seeding_time_limit: -1,
				index: 0,
				last_activity: now - 3600,
				magnet_uri: "magnet:?xt=urn:btih:abc123def456789",
				max_inactive_seeding_time: -1,
				max_ratio: 1.0,
				max_seeding_time: -1,
				name: "ubuntu-24.04-desktop-amd64.iso",
				num_complete: 150,
				num_incomplete: 10,
				num_leechs: 5,
				num_seeds: 150,
				priority: 1,
				progress: 1,
				ratio: 1.05,
				ratio_limit: 1.0,
				save_path: "/downloads",
				seeding_time: 86400,
				seeding_time_limit: -1,
				seen_complete: 1,
				seq_dl: false,
				size: 5500000000,
				state: "uploading",
				state_enum: "uploading",
				super_seeding: false,
				tags: "",
				time_active: 172800,
				total_downloaded: 5500000000,
				total_uploaded: 5775000000,
				total_size: 5500000000,
				tracker: "https://ubuntu.com/bt",
				trackers_count: 1,
				up_limit: 0,
				upspeed: 567890,
				up_speed_avg: 560000,
				uploaded: 5775000000,
				uploaded_session: 567890,
				upspeed_avg: 560000,
				downloaded: 0,
			},
			{
				added_on: now - 86400 * 7,
				amount_left: 0,
				auto_tmm: true,
				category: "Software",
				completed: 100,
				completion_on: now - 86400 * 6,
				content_path: "/downloads/vscode-linux-x64.tar.gz",
				dl_limit: 0,
				dlspeed: 0,
				dl_speed_avg: 8_000_000,
				download_path: "",
				eta: 0,
				f_l_piece_prio: false,
				force_start: false,
				hash: "ghi789jkl012345",
				inactive_seeding_time_limit: -1,
				index: 2,
				last_activity: now - 7200,
				magnet_uri: "magnet:?xt=urn:btih:ghi789jkl012345",
				max_inactive_seeding_time: -1,
				max_ratio: 2.0,
				max_seeding_time: -1,
				name: "vscode-linux-x64.tar.gz",
				num_complete: 80,
				num_incomplete: 5,
				num_leechs: 3,
				num_seeds: 80,
				priority: 1,
				progress: 1,
				ratio: 0.5,
				ratio_limit: 2.0,
				save_path: "/downloads",
				seeding_time: 518400,
				seeding_time_limit: -1,
				seen_complete: 1,
				seq_dl: false,
				size: 350_000_000,
				state: "pausedUP",
				state_enum: "pausedUP",
				super_seeding: false,
				tags: "paused",
				time_active: 604800,
				total_downloaded: 350_000_000,
				total_uploaded: 175_000_000,
				total_size: 350_000_000,
				tracker: "https://example.com/tracker2",
				trackers_count: 1,
				up_limit: 0,
				upspeed: 0,
				up_speed_avg: 50_000,
				uploaded: 175_000_000,
				uploaded_session: 0,
				upspeed_avg: 50_000,
				downloaded: 350_000_000,
			},
			{
				added_on: now - 86400 * 2,
				amount_left: 800_000_000,
				auto_tmm: false,
				category: "Music",
				completed: 20,
				completion_on: 0,
				content_path: "",
				dl_limit: 0,
				dlspeed: 1_500_000,
				dl_speed_avg: 2_000_000,
				download_path: "",
				eta: 600,
				f_l_piece_prio: false,
				force_start: false,
				hash: "mno012pqr678901",
				inactive_seeding_time_limit: -1,
				index: 3,
				last_activity: now - 30,
				magnet_uri: "magnet:?xt=urn:btih:mno012pqr678901",
				max_inactive_seeding_time: -1,
				max_ratio: -1,
				max_seeding_time: -1,
				name: "album-flac打包.zip",
				num_complete: 15,
				num_incomplete: 20,
				num_leechs: 10,
				num_seeds: 15,
				priority: 1,
				progress: 0.2,
				ratio: 0,
				ratio_limit: -1,
				save_path: "/downloads/music",
				seeding_time: 0,
				seeding_time_limit: -1,
				seen_complete: 0,
				seq_dl: false,
				size: 1_000_000_000,
				state: "downloading",
				state_enum: "downloading",
				super_seeding: false,
				tags: "",
				time_active: 1800,
				total_downloaded: 200_000_000,
				total_uploaded: 0,
				total_size: 1_000_000_000,
				tracker: "https://example.com/tracker3",
				trackers_count: 2,
				up_limit: 0,
				upspeed: 0,
				up_speed_avg: 0,
				uploaded: 0,
				uploaded_session: 0,
				upspeed_avg: 0,
				downloaded: 200_000_000,
			},
			{
				added_on: now - 86400 * 5,
				amount_left: 0,
				auto_tmm: true,
				category: "",
				completed: 100,
				completion_on: now - 86400 * 4,
				content_path: "/downloads/arch-linux.iso",
				dl_limit: 0,
				dlspeed: 0,
				dl_speed_avg: 10_000_000,
				download_path: "",
				eta: 0,
				f_l_piece_prio: false,
				force_start: false,
				hash: "stu345vwx678901",
				inactive_seeding_time_limit: -1,
				index: 4,
				last_activity: now - 86400,
				magnet_uri: "magnet:?xt=urn:btih:stu345vwx678901",
				max_inactive_seeding_time: -1,
				max_ratio: 0.5,
				max_seeding_time: 604800,
				name: "arch-linux-2024.01.01-x86_64.iso",
				num_complete: 200,
				num_incomplete: 0,
				num_leechs: 0,
				num_seeds: 200,
				priority: 1,
				progress: 1,
				ratio: 0.5,
				ratio_limit: 0.5,
				save_path: "/downloads",
				seeding_time: 345600,
				seeding_time_limit: 604800,
				seen_complete: 1,
				seq_dl: false,
				size: 850_000_000,
				state: "stalledUP",
				state_enum: "stalledUP",
				super_seeding: false,
				tags: "",
				time_active: 432000,
				total_downloaded: 850_000_000,
				total_uploaded: 425_000_000,
				total_size: 850_000_000,
				tracker: "https://archlinux.org",
				trackers_count: 1,
				up_limit: 0,
				upspeed: 0,
				up_speed_avg: 100_000,
				uploaded: 425_000_000,
				uploaded_session: 0,
				upspeed_avg: 100_000,
				downloaded: 850_000_000,
			},
		];
	}

	async getTorrentPeers(hash: string): Promise<TorrentPeersResponse> {
		return {
			rid: 0,
			peers: {
				"62.34.210.30:30271": {
					client: "",
					connection: "μTP",
					country: "France",
					country_code: "fr",
					dl_speed: 0,
					downloaded: 0,
					files: "",
					flags: "P",
					flags_desc: "P = μTP",
					host_name: "",
					ip: "62.34.210.30",
					peer_id_client: "",
					port: 30271,
					progress: 0,
					relevance: 0,
					up_speed: 0,
					uploaded: 0,
				},
			},
		};
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async getTorrentFiles(_hash: string): Promise<TorrentFile[]> {
		return [
			{
				index: 0,
				name: "video.mp4",
				size: 5_000_000_000,
				progress: 1,
				priority: 7,
				is_seed: true,
				piece_range: [0, 5000],
			},
			{
				index: 1,
				name: "subtitle.srt",
				size: 5_000,
				progress: 1,
				priority: 1,
				is_seed: true,
				piece_range: [5001, 5002],
			},
			{
				index: 2,
				name: "cover.jpg",
				size: 500_000,
				progress: 1,
				priority: 1,
				is_seed: true,
				piece_range: [5003, 5010],
			},
			{
				index: 3,
				name: "bonus/extra.mkv",
				size: 1_500_000_000,
				progress: 0.5,
				priority: 2,
				is_seed: false,
				piece_range: [5011, 6500],
			},
		];
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async setFilePriority(
		_hash: string,
		_id: string,
		_priority: number,
	): Promise<void> {}

	private trackers = new Map<string, TorrentTracker[]>();

	async getTorrentTrackers(hash: string): Promise<TorrentTracker[]> {
		return this.trackers.get(hash) ?? this.defaultTrackers();
	}

	private editTrackers(
		hash: string,
		change: (trackers: TorrentTracker[]) => TorrentTracker[],
	) {
		const current = this.trackers.get(hash) ?? this.defaultTrackers();
		this.trackers.set(hash, change(current));
	}

	// Refuses like qBittorrent: 409 when the new URL is already there.
	async editTracker(hash: string, url: string, newUrl: string): Promise<void> {
		const current = await this.getTorrentTrackers(hash);
		if (current.some((tracker) => tracker.url === newUrl))
			throw new Error("Request failed: 409 - New tracker URL already exists");
		if (!current.some((tracker) => tracker.url === url))
			throw new Error("Request failed: 409 - Tracker not found");
		this.editTrackers(hash, (trackers) =>
			trackers.map((tracker) =>
				tracker.url === url
					? { ...tracker, url: newUrl, status: 0 as const, msg: "" }
					: tracker,
			),
		);
	}

	async addTrackers(hash: string, urls: string[]): Promise<void> {
		this.editTrackers(hash, (trackers) => {
			const tier = Math.max(0, ...trackers.map((tracker) => tracker.tier)) + 1;
			return [
				...trackers,
				...urls.map((url) => ({
					url,
					status: 0 as const,
					tier,
					num_peers: -1,
					num_seeds: -1,
					num_leeches: -1,
					num_downloaded: -1,
					min_announce: 0,
					next_announce: 0,
					updating: false,
					endpoints: [],
					msg: "",
				})),
			];
		});
	}

	async removeTrackers(hash: string, urls: string[]): Promise<void> {
		this.editTrackers(hash, (trackers) =>
			trackers.filter((tracker) => !urls.includes(tracker.url)),
		);
	}

	private defaultTrackers(): TorrentTracker[] {
		return [
			{
				url: "** [DHT] **",
				status: 2,
				tier: -1,
				num_peers: 12,
				num_seeds: 0,
				num_leeches: 0,
				num_downloaded: 0,
				min_announce: 0,
				next_announce: 0,
				updating: false,
				endpoints: [],
				msg: "",
			},
			{
				url: "https://example.com/tracker",
				status: 2,
				tier: 0,
				num_peers: 50,
				num_seeds: 100,
				num_leeches: 25,
				num_downloaded: 1000,
				min_announce: 300,
				next_announce: 1672531200,
				updating: false,
				endpoints: [],
				msg: "OK",
			},
			{
				url: "https://backup.com/tracker",
				status: 4,
				tier: 1,
				num_peers: 0,
				num_seeds: 0,
				num_leeches: 0,
				num_downloaded: 0,
				min_announce: 600,
				next_announce: 1672534800,
				updating: true,
				endpoints: [
					{
						bt_version: 1,
						min_announce: 600,
						msg: "Endpoint 1 OK",
						name: "Endpoint 1",
						next_announce: 1672534800,
						num_downloaded: 0,
						num_leeches: 0,
						num_peers: 0,
						num_seeds: 0,
						status: 2,
						updating: true,
					},
				],
				msg: "",
			},
		];
	}

	async addTorrents(
		_urls: string[],
		_files: File[],
		_options: AddTorrentOptions = {},
	): Promise<void> {}

	private categories: Record<string, TorrentCategory> = {
		Movies: { name: "Movies", savePath: "/downloads/movies" },
		Music: { name: "Music", savePath: "/downloads/music" },
		Software: { name: "Software", savePath: "" },
	};

	async getCategories(): Promise<Record<string, TorrentCategory>> {
		return { ...this.categories };
	}

	private tags = new Set(["linux", "paused", "favorite"]);

	async getTags(): Promise<string[]> {
		return [...this.tags].sort();
	}

	async createCategory(name: string): Promise<void> {
		this.categories[name] ??= { name, savePath: "" };
	}

	async setCategory(hashes: string[], category: string): Promise<void> {
		this.editTorrents(hashes, () => ({ category }));
	}

	async addTags(hashes: string[], tags: string[]): Promise<void> {
		tags.forEach((tag) => this.tags.add(tag));
		this.editTorrents(hashes, (torrent) => ({
			tags: [...new Set([...parseTags(torrent.tags), ...tags])].join(", "),
		}));
	}

	async removeTags(hashes: string[], tags: string[]): Promise<void> {
		this.editTorrents(hashes, (torrent) => ({
			tags: parseTags(torrent.tags)
				.filter((tag) => !tags.includes(tag))
				.join(", "),
		}));
	}

	async setAutoManagement(hashes: string[], enable: boolean): Promise<void> {
		this.editTorrents(hashes, () => ({ auto_tmm: enable }));
	}

	async toggleSequentialDownload(hashes: string[]): Promise<void> {
		this.editTorrents(hashes, (torrent) => ({ seq_dl: !torrent.seq_dl }));
	}

	async toggleFirstLastPiecePrio(hashes: string[]): Promise<void> {
		this.editTorrents(hashes, (torrent) => ({
			f_l_piece_prio: !torrent.f_l_piece_prio,
		}));
	}

	async setSuperSeeding(hashes: string[], value: boolean): Promise<void> {
		this.editTorrents(hashes, () => ({ super_seeding: value }));
	}

	async renameTorrent(hash: string, name: string): Promise<void> {
		this.editTorrents([hash], () => ({ name }));
	}

	async setLocation(hashes: string[], location: string): Promise<void> {
		this.editTorrents(hashes, () => ({ save_path: location, auto_tmm: false }));
	}

	async setDownloadLimit(hashes: string[], limit: number): Promise<void> {
		this.editTorrents(hashes, () => ({ dl_limit: limit }));
	}

	async setUploadLimit(hashes: string[], limit: number): Promise<void> {
		this.editTorrents(hashes, () => ({ up_limit: limit }));
	}

	async setShareLimits(hashes: string[], limits: ShareLimits): Promise<void> {
		this.editTorrents(hashes, () => ({
			ratio_limit: limits.ratioLimit,
			seeding_time_limit: limits.seedingTimeLimit,
			inactive_seeding_time_limit: limits.inactiveSeedingTimeLimit,
		}));
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async deleteTorrents(
		_hashes: string[],
		_deleteFiles: boolean = false,
	): Promise<void> {}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async pauseTorrents(_hashes: string[]): Promise<void> {}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async resumeTorrents(_hashes: string[]): Promise<void> {}

	async setForceStart(_hashes: string[], _forceStart: boolean): Promise<void> {}

	async getRSSFeeds(): Promise<RSSFeed[]> {
		return [
			{
				path: "Movie Releases",
				uid: "feed1",
				url: "https://example.com/rss/movies",
				title: "Movie Releases",
				hasError: false,
				isLoading: false,
				articles: [
					{
						id: "movie1",
						title: "Dune Part Two 2024 1080p",
						date: new Date(Date.now() - 1 * 86_400_000).toUTCString(),
						author: "anon",
						description: "Demo article",
						link: "https://example.com/movie1",
						torrentURL: "magnet:?xt=urn:btih:movie1",
						isRead: false,
					},
					{
						id: "movie2",
						title: "Oppenheimer 2023 2160p",
						date: new Date(Date.now() - 2 * 86_400_000).toUTCString(),
						author: "anon",
						description: "Demo article",
						link: "https://example.com/movie2",
						torrentURL: "magnet:?xt=urn:btih:movie2",
						isRead: false,
					},
					{
						id: "movie3",
						title: "Past Lives 2023 720p",
						date: new Date(Date.now() - 3 * 86_400_000).toUTCString(),
						author: "anon",
						description: "Demo article",
						link: "https://example.com/movie3",
						torrentURL: "magnet:?xt=urn:btih:movie3",
						isRead: true,
					},
				],
			},
			{
				path: "Linux\\Distributions",
				uid: "feed2",
				url: "https://example.com/rss/linux",
				title: "Distributions",
				hasError: false,
				isLoading: false,
				articles: [
					{
						id: "distro1",
						title: "ubuntu-24.04-desktop-amd64.iso",
						date: new Date(Date.now() - 1 * 86_400_000).toUTCString(),
						author: "anon",
						description: "Demo article",
						link: "https://example.com/distro1",
						torrentURL: "magnet:?xt=urn:btih:distro1",
						isRead: false,
					},
				],
			},
		];
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async addRSSFeed(_url: string): Promise<void> {}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async removeRSSItem(_path: string): Promise<void> {}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async markRSSAsRead(_itemPath: string, _articleId?: string): Promise<void> {}

	async getRSSRules(): Promise<{ rules: never[] }> {
		return { rules: [] };
	}

	async searchPlugins(): Promise<{
		plugins: { name: string; version: string; enabled: boolean }[];
	}> {
		return {
			plugins: [
				{ name: "Rarbg", version: "1.0", enabled: true },
				{ name: "The Pirate Bay", version: "2.1", enabled: true },
				{ name: "1337x", version: "1.5", enabled: false },
			],
		};
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async startSearch(_pattern: string): Promise<{ id: number }> {
		return { id: 12345 };
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async stopSearch(_id: number): Promise<void> {}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async deleteSearch(_id: number): Promise<void> {}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async getSearchResults(
		_id: number,
		offset = 0,
	): Promise<{ results: SearchResult[]; status: string }> {
		if (offset > 0) return { results: [], status: "Stopped" };
		return {
			results: [
				{
					descrLink: "https://example.com/1",
					fileName: "ubuntu-24.04-desktop-amd64.iso",
					fileSize: 5_500_000_000,
					fileUrl: "magnet:1",
					nbLeechers: 100,
					nbSeeders: 500,
					siteUrl: "https://example.com",
				},
				{
					descrLink: "https://example.com/2",
					fileName: "fedora-40-workstation.iso",
					fileSize: 2_200_000_000,
					fileUrl: "magnet:2",
					nbLeechers: 50,
					nbSeeders: 200,
					siteUrl: "https://example.com",
				},
			],
			status: "Stopped",
		};
	}

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	async getLogs(
		_normal: boolean = true,
		lastId: number = -1,
	): Promise<LogEntry[]> {
		const now = Math.floor(Date.now() / 1000);
		// Oldest first and only after lastId, like qBittorrent.
		const entries: LogEntry[] = [
			{
				id: 1,
				timestamp: now - 60,
				type: LogType.Info,
				message: "qBittorrent v5.0.1 started",
			},
			{
				id: 2,
				timestamp: now - 120,
				type: LogType.Info,
				message: "Listening on IP: 0.0.0.0:8080",
			},
			{
				id: 3,
				timestamp: now - 180,
				type: LogType.Warning,
				message:
					'Tracker "https://bad-tracker.com" failed: Connection timed out',
			},
			{
				id: 4,
				timestamp: now - 240,
				type: LogType.Info,
				message: "Downloaded ubuntu-24.04-desktop-amd64.iso (100%)",
			},
			{
				id: 5,
				timestamp: now - 300,
				type: LogType.Info,
				message: 'Torrent category "Movies" created',
			},
		];
		return entries
			.sort((a, b) => a.id - b.id)
			.filter((entry) => entry.id > lastId);
	}
}

export const demoClient = new DemoQBittorrentClient();
