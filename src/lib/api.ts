import type {
	AppConfig,
	MainData,
	TorrentFile,
	TorrentTracker,
	RSSFeed,
	RSSRule,
	SearchResult,
	LogEntry,
	TransferInfo,
	TorrentPeersResponse,
	Preferences,
	AddTorrentOptions,
	ShareLimits,
	TorrentCategory,
} from "@/types";

import { demoClient } from "./demoClient";

const DEFAULT_USER = "admin";

/** /rss/items tree: a folder maps names to feeds or sub-folders. */
interface RSSTree {
	[name: string]: RSSTree | Omit<RSSFeed, "path">;
}

const isRSSFeed = (
	node: RSSTree | Omit<RSSFeed, "path">,
): node is Omit<RSSFeed, "path"> =>
	typeof (node as Omit<RSSFeed, "path">).uid === "string";

function flattenRSSTree(tree: RSSTree, parent = ""): RSSFeed[] {
	return Object.entries(tree).flatMap(([name, node]) => {
		const path = parent ? `${parent}\\${name}` : name;
		if (!isRSSFeed(node)) return flattenRSSTree(node, path);
		return [
			{
				...node,
				path,
				title: node.title || name,
				hasError: !!node.hasError,
				isLoading: !!node.isLoading,
				articles: node.articles ?? [],
			},
		];
	});
}

// Authentication relies on qBittorrent's SID session cookie, which the browser
// stores and sends itself (same origin). The password is only kept in memory,
// to log in again transparently when the session expires.
class QBittorrentClient {
	private username: string;
	private password: string;
	private authenticated = false;
	private pendingLogin: Promise<boolean> | null = null;
	private authLostListeners = new Set<() => void>();

	constructor(username?: string, password?: string) {
		this.username = username || DEFAULT_USER;
		this.password = password || "";
	}

	/** Omitting `password` keeps the current one. */
	setCredentials(username: string, password?: string) {
		this.username = username;
		if (password !== undefined) this.password = password;
	}

	getUsername() {
		return this.username;
	}

	isConfigured(): boolean {
		return this.authenticated;
	}

	/**
	 * Called when the session is gone and cannot be renewed (no password in
	 * memory, or it was refused): the app must ask to log in again. Returns
	 * the function that removes the listener.
	 */
	onAuthLost(listener: () => void) {
		this.authLostListeners.add(listener);
		return () => {
			this.authLostListeners.delete(listener);
		};
	}

	private async request<T>(
		endpoint: string,
		options: RequestInit = {},
	): Promise<T> {
		let response = await fetch(endpoint, options);

		// Session expired: log in again once with the in-memory credentials,
		// then retry the request.
		if (
			(response.status === 403 || response.status === 401) &&
			this.authenticated &&
			this.password
		) {
			if (await this.relogin()) {
				response = await fetch(endpoint, options);
			}
		}

		const responseText = await response.text();

		if (!response.ok) {
			if (response.status === 403 || response.status === 401) {
				if (this.authenticated) {
					this.authenticated = false;
					this.authLostListeners.forEach((listener) => listener());
				}
				throw new Error("Authentication required");
			}
			throw new Error(`Request failed: ${response.status} - ${responseText}`);
		}

		try {
			return JSON.parse(responseText);
		} catch {
			return responseText as T;
		}
	}

	async login(): Promise<boolean> {
		const formData = new URLSearchParams();
		formData.append("username", this.username);
		formData.append("password", this.password);

		const response = await fetch(`/api/v2/auth/login`, {
			method: "POST",
			body: formData,
		});
		// Too many failed attempts: qBittorrent bans the IP for a while. Not
		// the same as wrong credentials, so not reported as such.
		if (response.status === 403) throw new Error("banned");
		// qBittorrent < 5.2 answers 200 with "Ok." / "Fails." (even on wrong
		// credentials); 5.2+ answers 204 No Content on success.
		const body = await response.text();
		this.authenticated =
			response.status === 204 || (response.ok && body.trim() === "Ok.");
		return this.authenticated;
	}

	// Concurrent requests hitting an expired session share a single login.
	private relogin(): Promise<boolean> {
		if (!this.pendingLogin) {
			this.pendingLogin = this.login()
				.catch(() => false)
				.finally(() => {
					this.pendingLogin = null;
				});
		}
		return this.pendingLogin;
	}

	/** Checks whether the browser already holds a valid session cookie. */
	async checkSession(): Promise<boolean> {
		try {
			await this.request<string>("/api/v2/app/version");
			this.authenticated = true;
		} catch {
			this.authenticated = false;
		}
		return this.authenticated;
	}

	/**
	 * Whether qBittorrent lets this client in without authentication ("bypass
	 * authentication for clients on localhost / in whitelisted IP subnets").
	 * Tested without cookies, since the server hands out a session cookie to
	 * bypassed clients anyway. If so, the client is considered authenticated.
	 */
	async checkAuthBypass(): Promise<boolean> {
		try {
			const response = await fetch("/api/v2/app/version", {
				credentials: "omit",
			});
			if (response.ok) this.authenticated = true;
			return response.ok;
		} catch {
			return false;
		}
	}

	async logout(): Promise<void> {
		this.authenticated = false;
		this.password = "";
		await this.request("/api/v2/auth/logout", { method: "POST" });
	}

	async getAppVersion(): Promise<string> {
		return this.request<string>("/api/v2/app/version");
	}

	async getAppConfig(): Promise<AppConfig> {
		return this.request<AppConfig>("/api/v2/app/config");
	}

	async getPreferences(): Promise<Omit<Preferences, "columns" | "sizeUnit">> {
		return this.request<Omit<Preferences, "columns" | "sizeUnit">>("/api/v2/app/preferences");
	}

	async setPreferences(prefs: Record<string, unknown>): Promise<void> {
		const body = new URLSearchParams();
		body.append("json", JSON.stringify(prefs));
		await this.request("/api/v2/app/setPreferences", {
			method: "POST",
			body,
		});
	}

	async revertToDefaultWebUI(): Promise<void> {
		await this.setPreferences({ alternative_webui_enabled: false });
	}

	async getTransferInfo(): Promise<TransferInfo> {
		return this.request<TransferInfo>("/api/v2/transfer/info");
	}

	/** Whether the alternative speed limits are enabled. */
	async getAltSpeedLimitsEnabled(): Promise<boolean> {
		const mode = await this.request<number | string>(
			"/api/v2/transfer/speedLimitsMode",
		);
		return String(mode) === "1";
	}

	async toggleAltSpeedLimits(): Promise<void> {
		await this.request("/api/v2/transfer/toggleSpeedLimitsMode", {
			method: "POST",
		});
	}

	/**
	 * Incremental sync: only returns what changed since response `rid`
	 * (a full update when `rid` is 0 or unknown to the server).
	 */
	async getMainData(rid: number): Promise<MainData> {
		return this.request<MainData>(`/api/v2/sync/maindata?rid=${rid}`);
	}

	async getTorrentFiles(hash: string): Promise<TorrentFile[]> {
		return this.request<TorrentFile[]>(`/api/v2/torrents/files?hash=${hash}`);
	}

	async getTorrentPeers(hash: string): Promise<TorrentPeersResponse> {
		return this.request<TorrentPeersResponse>(
			`/api/v2/sync/torrentPeers?hash=${hash}`,
		);
	}

	async setFilePriority(
		hash: string,
		id: string,
		priority: number,
	): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("hash", hash);
		formData.append("id", id);
		formData.append("priority", priority.toString());

		await this.request("/api/v2/torrents/filePrio", {
			method: "POST",
			body: formData,
		});
	}

	async getTorrentTrackers(hash: string): Promise<TorrentTracker[]> {
		return this.request<TorrentTracker[]>(
			`/api/v2/torrents/trackers?hash=${hash}`,
		);
	}

	/**
	 * Adds torrents from links (magnet / http, one request for all of them)
	 * and .torrent files. Options left undefined use qBittorrent's defaults.
	 */
	async addTorrents(
		urls: string[],
		files: File[],
		options: AddTorrentOptions = {},
	): Promise<void> {
		const formData = new FormData();
		if (urls.length > 0) formData.append("urls", urls.join("\n"));
		for (const file of files) formData.append("torrents", file, file.name);
		if (options.savePath) formData.append("savepath", options.savePath);
		if (options.category) formData.append("category", options.category);
		if (options.stopped !== undefined) {
			// "stopped" since qBittorrent 5, "paused" before.
			formData.append("stopped", String(options.stopped));
			formData.append("paused", String(options.stopped));
		}
		if (options.autoTMM !== undefined)
			formData.append("autoTMM", String(options.autoTMM));

		const result = await this.request<string>("/api/v2/torrents/add", {
			method: "POST",
			body: formData,
		});
		// qBittorrent < 5 answers 200 "Fails." when nothing could be added.
		if (typeof result === "string" && result.trim() === "Fails.")
			throw new Error("add_failed");
	}

	async getCategories(): Promise<Record<string, TorrentCategory>> {
		return this.request<Record<string, TorrentCategory>>(
			"/api/v2/torrents/categories",
		);
	}

	async deleteTorrents(
		hashes: string[],
		deleteFiles: boolean = false,
	): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("hashes", hashes.join("|"));
		formData.append("deleteFiles", deleteFiles.toString());

		await this.request("/api/v2/torrents/delete", {
			method: "POST",
			body: formData,
		});
	}

	async pauseTorrents(hashes: string[]): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("hashes", hashes.join("|"));

		await this.request("/api/v2/torrents/stop", {
			method: "POST",
			body: formData,
		});
	}

	async resumeTorrents(hashes: string[]): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("hashes", hashes.join("|"));

		await this.request("/api/v2/torrents/start", {
			method: "POST",
			body: formData,
		});
	}

	async setForceStart(hashes: string[], forceStart: boolean): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("hashes", hashes.join("|"));
		formData.append("value", forceStart ? "true" : "false");
		await this.request("/api/v2/torrents/setForceStart", {
			method: "POST",
			body: formData,
		});
	}

	private async post(endpoint: string, fields: Record<string, string>) {
		await this.request(endpoint, {
			method: "POST",
			body: new URLSearchParams(fields),
		});
	}

	/** Every tag known to qBittorrent, used by a torrent or not. */
	async getTags(): Promise<string[]> {
		return this.request<string[]>("/api/v2/torrents/tags");
	}

	/**
	 * New category saved in qBittorrent's default folder for categories.
	 * qBittorrent answers 409 when it already exists (or the name is invalid,
	 * which setCategory reports next): not an error here.
	 */
	async createCategory(name: string): Promise<void> {
		try {
			await this.post("/api/v2/torrents/createCategory", {
				category: name,
				savePath: "",
			});
		} catch (error) {
			if (!(error instanceof Error && error.message.startsWith("Request failed: 409")))
				throw error;
		}
	}

	/**
	 * An empty category removes it. With automatic management on, qBittorrent
	 * moves the files to the folder of the new category.
	 */
	async setCategory(hashes: string[], category: string): Promise<void> {
		await this.post("/api/v2/torrents/setCategory", {
			hashes: hashes.join("|"),
			category,
		});
	}

	/** Tags that do not exist yet are created. */
	async addTags(hashes: string[], tags: string[]): Promise<void> {
		await this.post("/api/v2/torrents/addTags", {
			hashes: hashes.join("|"),
			tags: tags.join(","),
		});
	}

	async removeTags(hashes: string[], tags: string[]): Promise<void> {
		await this.post("/api/v2/torrents/removeTags", {
			hashes: hashes.join("|"),
			tags: tags.join(","),
		});
	}

	/** Turning it on moves the files to the folder of their category. */
	async setAutoManagement(hashes: string[], enable: boolean): Promise<void> {
		await this.post("/api/v2/torrents/setAutoManagement", {
			hashes: hashes.join("|"),
			enable: String(enable),
		});
	}

	/**
	 * Flips sequential download on each torrent: only pass the torrents that
	 * must change, or those already in the wanted state are flipped back.
	 */
	async toggleSequentialDownload(hashes: string[]): Promise<void> {
		await this.post("/api/v2/torrents/toggleSequentialDownload", {
			hashes: hashes.join("|"),
		});
	}

	/** Same as toggleSequentialDownload: a flip, not a set. */
	async toggleFirstLastPiecePrio(hashes: string[]): Promise<void> {
		await this.post("/api/v2/torrents/toggleFirstLastPiecePrio", {
			hashes: hashes.join("|"),
		});
	}

	async setSuperSeeding(hashes: string[], value: boolean): Promise<void> {
		await this.post("/api/v2/torrents/setSuperSeeding", {
			hashes: hashes.join("|"),
			value: String(value),
		});
	}

	async renameTorrent(hash: string, name: string): Promise<void> {
		await this.post("/api/v2/torrents/rename", { hash, name });
	}

	/** Moves the files and turns automatic management off. */
	async setLocation(hashes: string[], location: string): Promise<void> {
		await this.post("/api/v2/torrents/setLocation", {
			hashes: hashes.join("|"),
			location,
		});
	}

	/** Bytes per second, 0 = no limit. */
	async setDownloadLimit(hashes: string[], limit: number): Promise<void> {
		await this.post("/api/v2/torrents/setDownloadLimit", {
			hashes: hashes.join("|"),
			limit: String(limit),
		});
	}

	/** Bytes per second, 0 = no limit. */
	async setUploadLimit(hashes: string[], limit: number): Promise<void> {
		await this.post("/api/v2/torrents/setUploadLimit", {
			hashes: hashes.join("|"),
			limit: String(limit),
		});
	}

	/**
	 * The three limits are always sent together. -2 = global limit, -1 = no
	 * limit; times in minutes.
	 */
	async setShareLimits(hashes: string[], limits: ShareLimits): Promise<void> {
		await this.post("/api/v2/torrents/setShareLimits", {
			hashes: hashes.join("|"),
			ratioLimit: String(limits.ratioLimit),
			seedingTimeLimit: String(limits.seedingTimeLimit),
			inactiveSeedingTimeLimit: String(limits.inactiveSeedingTimeLimit),
		});
	}

	/** The old URL is "url" since qBittorrent 5, "origUrl" before: both sent. */
	async editTracker(hash: string, url: string, newUrl: string): Promise<void> {
		await this.post("/api/v2/torrents/editTracker", {
			hash,
			url,
			origUrl: url,
			newUrl,
		});
	}

	async addTrackers(hash: string, urls: string[]): Promise<void> {
		await this.post("/api/v2/torrents/addTrackers", {
			hash,
			urls: urls.join("\n"),
		});
	}

	async removeTrackers(hash: string, urls: string[]): Promise<void> {
		await this.post("/api/v2/torrents/removeTrackers", {
			hash,
			urls: urls.join("|"),
		});
	}

	/**
	 * Every feed with its articles. qBittorrent returns a tree of folders and
	 * feeds keyed by name; it is flattened here, each feed keeping its item
	 * path (names joined with "\"), which the other RSS endpoints take.
	 */
	async getRSSFeeds(): Promise<RSSFeed[]> {
		const tree = await this.request<RSSTree>(
			"/api/v2/rss/items?withData=true",
		);
		return flattenRSSTree(tree);
	}

	async addRSSFeed(url: string): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("url", url);

		await this.request("/api/v2/rss/addFeed", {
			method: "POST",
			body: formData,
		});
	}

	/** Removes a feed or folder, by item path. */
	async removeRSSItem(path: string): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("path", path);

		await this.request("/api/v2/rss/removeItem", {
			method: "POST",
			body: formData,
		});
	}

	/** Marks one article, or the whole feed without `articleId`, as read. */
	async markRSSAsRead(itemPath: string, articleId?: string): Promise<void> {
		const formData = new URLSearchParams();
		formData.append("itemPath", itemPath);
		if (articleId) formData.append("articleId", articleId);

		await this.request("/api/v2/rss/markAsRead", {
			method: "POST",
			body: formData,
		});
	}

	async getRSSRules(): Promise<{ rules: RSSRule[] }> {
		return this.request("/api/v2/rss/rules");
	}

	async searchPlugins(): Promise<{
		plugins: { name: string; version: string; enabled: boolean }[];
	}> {
		return this.request("/api/v2/search/plugins");
	}

	async startSearch(pattern: string): Promise<{ id: number }> {
		const body = `pattern=${encodeURIComponent(pattern).replace(/%20/g, "+")}&plugins=enabled&category=all`;

		return this.request("/api/v2/search/start", {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body,
		});
	}

	async stopSearch(id: number): Promise<void> {
		const body = `id=${id}`;
		await this.request("/api/v2/search/stop", {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body,
		});
	}

	/** Results from `offset` on: polling only fetches the new ones. */
	async getSearchResults(
		id: number,
		offset = 0,
	): Promise<{ results: SearchResult[]; status: string }> {
		return this.request(
			`/api/v2/search/results?id=${id}&offset=${offset}`,
		);
	}

	/** Stops the search if needed and frees its results on the server. */
	async deleteSearch(id: number): Promise<void> {
		const body = new URLSearchParams();
		body.append("id", String(id));
		await this.request("/api/v2/search/delete", { method: "POST", body });
	}

	async getLogs(
		normal: boolean = true,
		lastId: number = -1,
	): Promise<LogEntry[]> {
		return this.request(`/api/v2/log/main?normal=${normal}&lastId=${lastId}`);
	}
}

export const qbitClient =
	import.meta.env.VITE_DEMO_MODE === "true"
		? demoClient
		: new QBittorrentClient();
