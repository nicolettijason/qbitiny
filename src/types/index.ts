import { defaultPreferences } from "@/constants";

export interface AppConfig {
	webuiPort: number;
	webuiPortForwarded: boolean;
	locale: string;
	authDomain: string;
	serverState: string;
	browseLicense: boolean;
	donateLevel: number;
	updateToMajor: boolean;
}

export interface Torrent {
	added_on: number;
	amount_left: number;
	auto_tmm: boolean;
	category: string;
	completed: number;
	completion_on: number;
	content_path: string;
	dl_limit: number;
	dlspeed: number;
	dl_speed_avg: number;
	downloaded: number;
	download_path: string;
	eta: number;
	f_l_piece_prio: boolean;
	force_start: boolean;
	hash: string;
	inactive_seeding_time_limit: number;
	index: number;
	last_activity: number;
	magnet_uri: string;
	max_inactive_seeding_time: number;
	max_ratio: number;
	max_seeding_time: number;
	name: string;
	num_complete: number;
	num_incomplete: number;
	num_leechs: number;
	num_seeds: number;
	priority: number;
	progress: number;
	ratio: number;
	ratio_limit: number;
	save_path: string;
	seeding_time: number;
	seeding_time_limit: number;
	seen_complete: number;
	/** Sequential download. */
	seq_dl: boolean;
	size: number;
	state: TorrentState;
	state_enum: string;
	super_seeding: boolean;
	tags: string;
	time_active: number;
	total_downloaded: number;
	total_uploaded: number;
	total_size: number;
	tracker: string;
	trackers_count: number;
	up_limit: number;
	upspeed: number;
	up_speed_avg: number;
	uploaded: number;
	uploaded_session: number;
	upspeed_avg: number;
}

/** Response of /api/v2/sync/maindata (only the parts used by the app). */
export interface TorrentCategory {
	name: string;
	savePath: string;
}

/** -2 = global limit, -1 = no limit; times in minutes. */
export interface ShareLimits {
	ratioLimit: number;
	seedingTimeLimit: number;
	inactiveSeedingTimeLimit: number;
}

/** Options of /torrents/add; undefined = qBittorrent's default. */
export interface AddTorrentOptions {
	savePath?: string;
	category?: string;
	stopped?: boolean;
	autoTMM?: boolean;
}

export interface MainData {
	rid: number;
	full_update?: boolean;
	/** Keyed by hash; on partial updates only the changed fields are present. */
	torrents?: Record<string, Partial<Torrent>>;
	torrents_removed?: string[];
}

export type ColumnsConfig =Record<Columns, ColumnConfigDetail>;

export type ColumnConfigDetail = {
	active: boolean;
	order: number;
};

export type TorrentState =
	| "error"
	| "missingFiles"
	| "uploading"
	| "pausedUP"
	| "stoppedUP"
	| "queuedUP"
	| "stalledUP"
	| "checkingUP"
	| "forcedUP"
	| "downloading"
	| "pausedDL"
	| "stoppedDL"
	| "queuedDL"
	| "stalledDL"
	| "checkingDL"
	| "forcedDL"
	| "metaDL"
	| "forcedMetaDL"
	| "allocating"
	| "checkingResumeData"
	| "moving";

export interface TorrentFile {
	index: number;
	name: string;
	size: number;
	progress: number;
	priority: FilePriority;
	is_seed: boolean;
	piece_range: [number, number];
}

export type FilePriority = 0 | 1 | 2 | 7;

export interface TrackerEndpoint {
	bt_version: number;
	min_announce: number;
	msg: string;
	name: string;
	next_announce: number;
	num_downloaded: number;
	num_leeches: number;
	num_peers: number;
	num_seeds: number;
	status: TrackerStatus;
	updating: boolean;
}

export interface TorrentTracker {
	url: string;
	status: TrackerStatus;
	tier: number;
	msg: string;
	num_peers: number;
	num_seeds: number;
	num_leeches: number;
	num_downloaded: number;
	min_announce: number;
	next_announce: number;
	updating: boolean;
	endpoints: TrackerEndpoint[];
}
export interface TorrentPeer {
	client: string;
	connection: string; // ex: "BT", "web", "uTP"...
	country?: string;
	country_code?: string;
	dl_speed: number;
	downloaded: number;
	files: string;
	flags: string;
	flags_desc: string;
	host_name: string;
	ip: string;
	peer_id_client: string;
	port: number;
	progress: number;
	relevance: number;
	up_speed: number;
	uploaded: number;
}

export interface TorrentPeersResponse {
	rid: number;
	full_update?: boolean;
	peers?: Record<string, TorrentPeer>; // clé = "ip:port"
	peers_removed?: string[]; // pairs déconnectés depuis le dernier rid
}

export type TrackerStatus = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Article of an RSS feed, as returned by /api/v2/rss/items?withData=true. */
export interface RSSArticle {
	id: string;
	title: string;
	date?: string;
	author?: string;
	description?: string;
	/** Page of the article. */
	link?: string;
	/** Torrent (or magnet) the article points to. */
	torrentURL?: string;
	isRead?: boolean;
}

/** RSS feed, flattened out of qBittorrent's folder tree. */
export interface RSSFeed {
	/** Item path in qBittorrent's RSS tree (folders joined with "\\"). */
	path: string;
	uid: string;
	url: string;
	title: string;
	hasError: boolean;
	isLoading: boolean;
	lastBuildDate?: string;
	articles: RSSArticle[];
}

export interface RSSRule {
	enabled: boolean;
	mustContain: string;
	mustNotContain: string;
	useRegex: boolean;
	caseSensitive: boolean;
	addToCategory: string;
	savePath?: string;
}

export interface SearchResult {
	descrLink: string;
	fileName: string;
	fileSize: number;
	fileUrl: string;
	nbLeechers: number;
	nbSeeders: number;
	siteUrl: string;
}

export type SearchStatus =
	| "Running"
	| "Stopped"
	| "Paused"
	| "Completed"
	| "Error";

export interface LogEntry {
	id: number;
	timestamp: number;
	type: LogType;
	message: string;
}

/** Log levels as returned by /api/v2/log/main (bit flags). */
export const LogType = {
	Normal: 1,
	Info: 2,
	Warning: 4,
	Critical: 8,
} as const;

export type LogType = (typeof LogType)[keyof typeof LogType];

export interface TransferInfo {
	connection_status: string;
	dht_nodes: number;
	dl_info_data: number;
	dl_info_speed: number;
	dl_rate_limit: number;
	up_info_data: number;
	up_info_speed: number;
	up_rate_limit: number;
}

/** Content layout of added torrents (folder created or not). */
export type TorrentContentLayout = "Original" | "Subfolder" | "NoSubfolder";

export interface Preferences {
	columns: ColumnsConfig;
	locale: string;
	save_path: string;
	temp_path: string;
	temp_path_enabled: boolean;
	/** Replaces create_subfolder_enabled since qBittorrent 4.3.2. */
	torrent_content_layout: TorrentContentLayout;
	/**
	 * "Start paused" as shown in the settings. qBittorrent 5 renamed it
	 * add_stopped_enabled: both are read and written.
	 */
	start_paused_enabled: boolean;
	add_stopped_enabled?: boolean;
	auto_tmm_enabled: boolean;
	queueing_enabled: boolean;
	max_active_downloads: number;
	max_active_torrents: number;
	max_active_uploads: number;
	dl_limit: number;
	up_limit: number;
	alt_dl_limit: number;
	alt_up_limit: number;
	listen_port: number;
	upnp: boolean;
	random_port: boolean;
	dht: boolean;
	pex: boolean;
	lsd: boolean;
	encryption: number;
	web_ui_username: string;
	bypass_local_auth: boolean;
	bypass_auth_subnet_whitelist_enabled: boolean;
	/** Subnets separated by newlines (commas are also accepted when saving). */
	bypass_auth_subnet_whitelist: string;
}

export type Columns = keyof typeof defaultPreferences.columns;

export type SortDirection = "asc" | "desc";

export type TorrentStateFilter =
	| "downloading"
	| "seeding"
	| "completed"
	| "paused"
	| "stopped"
	| "error";

/** Sort and filters applied to the torrent list when it is first displayed. */
export interface TorrentListDefaults {
	sortField: Columns;
	sortDirection: SortDirection;
	states: TorrentStateFilter[];
	categories: string[];
	trackers: string[];
}
