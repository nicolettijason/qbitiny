import type { CSSProperties, KeyboardEvent } from "react";
import { defaultPreferences } from "@/constants";
import type { TFunction, TranslationKey } from "@/i18n";

/**
 * Get stored table view settings (columns configuration)
 * Now accepts settings as a parameter to work with context
 */
export const getStoredTableSettings = (
	storedSettings: typeof defaultPreferences.columns,
) => {
	return { ...defaultPreferences.columns, ...storedSettings };
};

/**
 * Format bytes to human-readable size
 * @param bytes - Number of bytes
 * @param sizeUnit - Size unit (defaults to 'B')
 */
export function formatSize(bytes: number, sizeUnit?: string): string {
	sizeUnit = sizeUnit || "B";
	// qBittorrent uses -1 for sizes it does not know yet (e.g. no metadata).
	if (bytes < 0 || !Number.isFinite(bytes)) return "—";
	if (!bytes) return `0 ${sizeUnit}`;
	const k = 1024;
	const sizes = [
		sizeUnit,
		`K${sizeUnit}`,
		`M${sizeUnit}`,
		`G${sizeUnit}`,
		`T${sizeUnit}`,
		`P${sizeUnit}`,
	];
	// Within the units above: under 1 byte (fractions) or over 1023 PiB.
	const i = Math.min(
		sizes.length - 1,
		Math.max(0, Math.floor(Math.log(bytes) / Math.log(k))),
	);
	return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

/**
 * Progress as a whole percentage. Never 100 before the end: 99.6 % shows
 * as 99, not as a finished torrent.
 */
export function progressPercent(progress: number): number {
	if (progress >= 1) return 100;
	return Math.min(99, Math.round(progress * 100));
}

export function formatTime(seconds: number): string {
	if (seconds < 0 || seconds >= 8640000) return "--";
	if (seconds < 60) return `${seconds}s`;
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
	if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
	return `${Math.floor(seconds / 86400)}d`;
}

export function formatNextAnnounce(
	timestampSeconds: number,
	t: TFunction,
): string {
	if (!timestampSeconds) return "—";
	const diff = timestampSeconds - Math.floor(Date.now() / 1000);
	if (diff <= 0) return t("detail.now");
	return formatTime(diff);
}

export function formatDate(timestampSeconds: number): string {
	const date = new Date(timestampSeconds * 1000);
	const pad = (n: number) => String(n).padStart(2, "0");

	const jour = pad(date.getDate());
	const mois = pad(date.getMonth() + 1);
	const annee = date.getFullYear();
	const heures = pad(date.getHours());
	const minutes = pad(date.getMinutes());
	const secondes = pad(date.getSeconds());

	return `${jour}/${mois}/${annee} ${heures}:${minutes}:${secondes}`;
}

/** Tags of a torrent: qBittorrent sends them as one comma-separated string. */
export function parseTags(tags: string): string[] {
	return tags
		.split(",")
		.map((tag) => tag.trim())
		.filter(Boolean);
}

export function isForcedState(state: string): boolean {
	return state.startsWith("forced");
}

export function isStoppedState(state: string): boolean {
	return state.startsWith("paused") || state.startsWith("stopped");
}

// State colours are theme tokens (index.css, --state-*) chosen for a 4.5:1
// contrast on both the light and dark backgrounds.
export function getStateColor(state: string, completedOn: number): string {
	if (isStoppedState(state) && completedOn > 0) return "text-state-completed";
	if (state === "downloading" || state === "forcedDL" || state === "metaDL")
		return "text-state-downloading";
	if (
		state === "uploading" ||
		state === "forcedUP" ||
		state === "checkingUP" ||
		state === "completed" ||
		state === "seeding"
	)
		return "text-state-seeding";
	if (isStoppedState(state)) return "text-state-paused";
	if (state === "error" || state === "missingFiles") return "text-destructive";
	return "text-muted-foreground";
}

/** Progress bar colour: same hue as the state label. */
export function getStateBarColor(state: string, completedOn: number): string {
	// Literal class names: Tailwind only generates classes it finds in the code.
	const bars: Record<string, string> = {
		"text-state-downloading": "bg-state-downloading",
		"text-state-seeding": "bg-state-seeding",
		"text-state-completed": "bg-state-completed",
		"text-state-paused": "bg-state-paused",
		"text-destructive": "bg-destructive",
	};
	return bars[getStateColor(state, completedOn)] ?? "bg-muted-foreground/60";
}

const STATE_LABEL_KEYS: Record<string, TranslationKey> = {
	downloading: "state.downloading",
	pausedDL: "state.paused",
	pausedUP: "state.paused",
	stoppedDL: "state.stopped",
	stoppedUP: "state.stopped",
	uploading: "state.seeding",
	completed: "state.completed",
	seeding: "state.seeding",
	stalledDL: "state.stalled",
	stalledUP: "state.stalled",
	checkingUP: "state.checking",
	checkingDL: "state.checking",
	error: "state.error",
	forcedDL: "state.forcedDownloading",
	forcedUP: "state.forcedSeeding",
	forcedMetaDL: "state.metaDL",
	metaDL: "state.metaDL",
	allocating: "state.allocating",
	checkingResumeData: "state.checking",
	moving: "state.moving",
	missingFiles: "state.missingFiles",
	queuedDL: "state.queued",
	queuedUP: "state.queued",
};

export function getStateLabel(state: string, completedOn: number, t: TFunction) {
	if (isStoppedState(state) && completedOn > 0) return t("state.completed");
	const key = STATE_LABEL_KEYS[state];
	return key ? t(key) : state;
}

const TRACKER_STATUS_KEYS: Record<number, TranslationKey> = {
	0: "trackerStatus.disabled",
	1: "trackerStatus.notContacted",
	2: "trackerStatus.working",
	3: "trackerStatus.updating",
	4: "trackerStatus.notWorking",
	5: "trackerStatus.error",
};

export function getTrackerStatusLabel(status: number, t: TFunction): string {
	return t(TRACKER_STATUS_KEYS[status] ?? "trackerStatus.unknown");
}

export function getTrackerStatusColor(status: number): string {
	switch (status) {
		case 2:
			return "text-state-seeding";
		case 3:
			return "text-state-downloading";
		case 1:
			return "text-state-paused";
		case 4:
		case 5:
			return "text-destructive";
		default:
			return "text-muted-foreground";
	}
}

/**
 * Copies text to the clipboard. `navigator.clipboard` only exists on secure
 * origins (HTTPS / localhost), which a qBittorrent server reached over plain
 * HTTP on the LAN is not: fall back to a hidden textarea + execCommand.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
	if (navigator.clipboard && window.isSecureContext) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			/* fall back below */
		}
	}

	// Insert it inside the open dialog/menu (if any), whose focus trap would
	// otherwise steal the focus back from a textarea placed in <body>.
	const container =
		document.activeElement?.closest('[role="dialog"], [role="menu"]') ??
		document.body;
	const textarea = document.createElement("textarea");
	textarea.value = text;
	textarea.setAttribute("readonly", "");
	textarea.style.position = "fixed";
	textarea.style.opacity = "0";
	container.appendChild(textarea);
	textarea.select();
	try {
		return document.execCommand("copy");
	} catch {
		return false;
	} finally {
		textarea.remove();
	}
}

export const generateTagColor =(tag?: string) => {
	if (!tag) {
		return undefined;
	}
	switch (tag.toLowerCase()) {
		case "radarr":
			return "#b6891c";
		case "sonarr":
			return "#00CCFF";
		case "lidarr":
			return "#009252";
		default: {
			const hash = Array.from(tag).reduce(
				(acc, char) => acc + char.charCodeAt(0),
				0,
			);
			return `hsl(${hash % 360}, 70%, 50%)`;
		}
	}
};

/** Parses the colours produced by generateTagColor (#rrggbb or hsl()). */
function parseColor(color: string): [number, number, number] | null {
	const hex = /^#([0-9a-f]{6})$/i.exec(color);
	if (hex) {
		const n = parseInt(hex[1], 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	const hsl = /^hsl\((\d+(?:\.\d+)?),\s*(\d+)%,\s*(\d+)%\)$/.exec(color);
	if (hsl) {
		const h = Number(hsl[1]);
		const s = Number(hsl[2]) / 100;
		const l = Number(hsl[3]) / 100;
		const k = (n: number) => (n + h / 30) % 12;
		const a = s * Math.min(l, 1 - l);
		const f = (n: number) =>
			l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
		return [f(0) * 255, f(8) * 255, f(4) * 255];
	}
	return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
	const channel = (c: number) => {
		const v = c / 255;
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

const DARK_TEXT = "#111827";

/**
 * Background + text colour for a category badge: the text is white or near
 * black, whichever contrasts most with the generated background.
 */
export function getTagStyle(tag?: string): CSSProperties | undefined {
	const backgroundColor = generateTagColor(tag);
	if (!backgroundColor) return undefined;
	const rgb = parseColor(backgroundColor);
	if (!rgb) return { backgroundColor, color: "white" };
	const lum = relativeLuminance(rgb);
	const dark = relativeLuminance(parseColor(DARK_TEXT)!);
	const contrastWhite = 1.05 / (lum + 0.05);
	const contrastDark = (lum + 0.05) / (dark + 0.05);
	return {
		backgroundColor,
		color: contrastWhite >= contrastDark ? "white" : DARK_TEXT,
	};
}

/**
 * Keyboard support for non-button elements acting as buttons: focusable,
 * activated with Enter or Space. Spread next to the element's onClick.
 */
export function activateOnKey(onActivate: () => void) {
	return {
		tabIndex: 0,
		onKeyDown: (e: KeyboardEvent) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				onActivate();
			}
		},
	};
}

/** Text fields keep their own keys and clipboard (Space, arrows, paste…). */
export function isTypingTarget(target: EventTarget | null): boolean {
	return (
		target instanceof HTMLElement &&
		(target.isContentEditable ||
			["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
	);
}

const LINK_PATTERN =
	/^(magnet:\?|https?:\/\/|bc:\/\/bt\/)|^[0-9a-f]{40}$|^[0-9a-f]{64}$|^[a-z2-7]{32}$/i;

/**
 * Splits pasted text into torrent links (magnet, http(s), bc://bt/ or a bare
 * info hash, which qBittorrent also accepts) and lines that are none of these.
 */
export function parseTorrentLinks(text: string): {
	links: string[];
	invalid: string[];
} {
	const lines = text
		.split(/\s+/)
		.map((line) => line.trim())
		.filter(Boolean);
	return {
		links: lines.filter((line) => LINK_PATTERN.test(line)),
		invalid: lines.filter((line) => !LINK_PATTERN.test(line)),
	};
}

export const isTorrentFile = (file: File) =>
	file.name.toLowerCase().endsWith(".torrent");
