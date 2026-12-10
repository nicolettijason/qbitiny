import { useMemo, useSyncExternalStore } from "react";

/**
 * Minimal hash router: `#/<tab>` and `#/torrents/<hash>` for the detail
 * dialog. Hash URLs work with qBittorrent's static file server and the
 * relative `base: "./"` build, and give the browser (and the Android back
 * button) a history to go back through.
 */

export const TABS = [
	"torrents",
	"add",
	"rss",
	"search",
	"logs",
	"settings",
] as const;

export type Tab = (typeof TABS)[number];

export interface Route {
	tab: Tab;
	/** Hash of the torrent whose detail dialog is open. */
	torrent: string | null;
}

const NAVIGATE_EVENT = "qbitiny:navigate";

function isTab(value: string): value is Tab {
	return (TABS as readonly string[]).includes(value);
}

/** A malformed escape (e.g. a hand-typed "%") must not crash the app. */
function safeDecode(value: string): string | null {
	try {
		return decodeURIComponent(value);
	} catch {
		return null;
	}
}

export function parseHash(hash: string): Route {
	const [tab = "", torrent] = hash.replace(/^#\/?/, "").split("/");
	if (!isTab(tab)) return { tab: "torrents", torrent: null };
	return {
		tab,
		torrent: tab === "torrents" && torrent ? safeDecode(torrent) : null,
	};
}

function toHash({ tab, torrent }: Route): string {
	return torrent ? `#/${tab}/${encodeURIComponent(torrent)}` : `#/${tab}`;
}

function subscribe(onChange: () => void) {
	window.addEventListener("popstate", onChange);
	window.addEventListener("hashchange", onChange);
	window.addEventListener(NAVIGATE_EVENT, onChange);
	return () => {
		window.removeEventListener("popstate", onChange);
		window.removeEventListener("hashchange", onChange);
		window.removeEventListener(NAVIGATE_EVENT, onChange);
	};
}

const getHash = () => window.location.hash;

export function useRoute(): Route {
	const hash = useSyncExternalStore(subscribe, getHash);
	return useMemo(() => parseHash(hash), [hash]);
}

let navigationGuard: (() => boolean) | null = null;
// Last route the app accepted, to put it back when the guard refuses a
// Back/Forward move or a hand-edited URL.
let currentHash = window.location.hash;

/**
 * Back/Forward and URL edits change the URL before the app hears of it:
 * ask the guard then, and restore the previous route if it says stay.
 * Registered at load, so before useRoute's listeners, which then see the
 * restored URL and do not re-render.
 */
function guardHistoryChange() {
	const hash = window.location.hash;
	if (hash === currentHash) return;
	if (navigationGuard && !navigationGuard()) {
		window.history.pushState({ qbitiny: true }, "", currentHash);
		return;
	}
	currentHash = hash;
}
window.addEventListener("popstate", guardHistoryChange);
window.addEventListener("hashchange", guardHistoryChange);

/**
 * Lets a view refuse to be left (e.g. unsaved settings), through navigate()
 * as well as the browser's Back/Forward buttons:
 * the guard returns false to stay. Returns the function that removes it.
 */
export function setNavigationGuard(guard: () => boolean) {
	navigationGuard = guard;
	return () => {
		if (navigationGuard === guard) navigationGuard = null;
	};
}

export function navigate(
	route: Pick<Route, "tab"> & Partial<Route>,
	{ replace = false }: { replace?: boolean } = {},
) {
	const hash = toHash({ torrent: null, ...route });
	if (hash === window.location.hash) return;
	if (navigationGuard && !navigationGuard()) return;
	if (replace) window.history.replaceState(window.history.state, "", hash);
	// Entries pushed by the app are flagged, see closeRoute.
	else window.history.pushState({ qbitiny: true }, "", hash);
	currentHash = hash;
	window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

/**
 * Leaves the current route (e.g. closing the detail dialog). When the app
 * pushed it, go back so "Close" and the browser Back button end in the same
 * place; on a deep link there is nothing to go back to, so replace it.
 */
export function closeRoute(fallback: Pick<Route, "tab"> & Partial<Route>) {
	if (window.history.state?.qbitiny) window.history.back();
	else navigate(fallback, { replace: true });
}
