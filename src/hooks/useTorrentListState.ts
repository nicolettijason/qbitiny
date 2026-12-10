import { useMemo, useState } from "react";
import type {
	Columns,
	SortDirection,
	Torrent,
	TorrentListDefaults,
	TorrentStateFilter,
} from "@/types";
import type { TFunction } from "@/i18n";
import { isStoppedState } from "@/helpers";

export const PAGE_SIZE = 20;

export const STATE_FILTERS: TorrentStateFilter[] = [
	"downloading",
	"seeding",
	"completed",
	"paused",
	"stopped",
	"error",
];

function toggleSetItem<T>(set: Set<T>, value: T): Set<T> {
	const next = new Set(set);
	if (next.has(value)) next.delete(value);
	else next.add(value);
	return next;
}

export function getStateFilterLabel(
	state: TorrentStateFilter,
	t: TFunction,
): string {
	return t(`state.${state}`);
}

export function getTrackerHost(tracker: string): string {
	try {
		return new URL(tracker).hostname || tracker;
	} catch {
		return tracker;
	}
}

function matchesTorrentState(
	torrent: Torrent,
	state: TorrentStateFilter,
): boolean {
	const torrentState = torrent.state;
	const isCompleted = torrent.progress === 1;

	switch (state) {
		case "downloading":
			return (
				torrentState.includes("DL") ||
				torrentState === "metaDL" ||
				torrentState === "forcedMetaDL" ||
				torrentState === "allocating"
			);
		case "seeding":
			// Neither "stoppedUP" (qBittorrent 5) nor "pausedUP" (4.x).
			return torrentState.includes("UP") && !isStoppedState(torrentState);
		case "completed":
			return isCompleted;
		case "paused":
			return torrentState.startsWith("paused");
		case "stopped":
			return torrentState.startsWith("stopped");
		case "error":
			return torrentState === "error" || torrentState === "missingFiles";
		default:
			return false;
	}
}

function matchesFilter(
	torrent: Torrent,
	selectedStates: Set<TorrentStateFilter>,
	selectedCategories: Set<string>,
	selectedTrackers: Set<string>,
): boolean {
	if (
		selectedStates.size > 0 &&
		!Array.from(selectedStates).some((state) =>
			matchesTorrentState(torrent, state),
		)
	) {
		return false;
	}

	if (
		selectedCategories.size > 0 &&
		!selectedCategories.has(torrent.category || "")
	) {
		return false;
	}

	if (
		selectedTrackers.size > 0 &&
		!selectedTrackers.has(getTrackerHost(torrent.tracker))
	) {
		return false;
	}

	return true;
}

function compareTorrents(a: Torrent, b: Torrent, field: Columns): number {
	switch (field) {
		case "name":
			return a.name.localeCompare(b.name);
		case "size":
			return a.size - b.size;
		case "progress":
			return a.progress - b.progress;
		case "dlspeed":
			return a.dlspeed - b.dlspeed;
		case "upspeed":
			return a.upspeed - b.upspeed;
		case "eta":
			return a.eta - b.eta;
		case "state":
			return a.state.localeCompare(b.state);
		case "ratio":
			return a.ratio - b.ratio;
		case "num_seeds":
			return a.num_seeds - b.num_seeds + (a.num_complete - b.num_complete);
		case "num_leechs":
			return (
				a.num_leechs - b.num_leechs + (a.num_incomplete - b.num_incomplete)
			);
		case "added_on":
			return a.added_on - b.added_on;
		case "uploaded":
			return a.uploaded - b.uploaded;
		case "uploaded_session":
			return a.uploaded_session - b.uploaded_session;
		case "category":
			return a.category.localeCompare(b.category);
		case "tracker":
			return a.tracker.localeCompare(b.tracker);
		default:
			return 0;
	}
}

/**
 * Selection, search, filters, sorting and pagination state for the torrent list.
 * `defaults` seeds the initial sort and filters, and is re-applied whenever
 * it changes.
 */
export function useTorrentListState(
	torrents: Torrent[] | undefined,
	defaults: TorrentListDefaults,
) {
	const [selected, setSelected] = useState<Set<string>>(new Set());
	// Shift+click / Shift+arrow ranges start at the anchor; the cursor is the
	// row moved by the arrow keys.
	const [anchor, setAnchor] = useState<string | null>(null);
	const [cursor, setCursor] = useState<string | null>(null);
	const [sortField, setSortField] = useState<Columns>(defaults.sortField);
	const [sortDirection, setSortDirection] = useState<SortDirection>(
		defaults.sortDirection,
	);
	const [currentPage, setCurrentPage] = useState(1);
	const [searchQuery, setSearchQuery] = useState("");
	const [selectedStates, setSelectedStates] = useState<Set<TorrentStateFilter>>(
		() => new Set(defaults.states),
	);
	const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
		() => new Set(defaults.categories),
	);
	const [selectedTrackers, setSelectedTrackers] = useState<Set<string>>(
		() => new Set(defaults.trackers),
	);

	// The list stays mounted across tab switches: apply new defaults as soon
	// as they are saved (e.g. from the settings).
	const [appliedDefaults, setAppliedDefaults] = useState(defaults);
	if (defaults !== appliedDefaults) {
		setAppliedDefaults(defaults);
		setSortField(defaults.sortField);
		setSortDirection(defaults.sortDirection);
		setSelectedStates(new Set(defaults.states));
		setSelectedCategories(new Set(defaults.categories));
		setSelectedTrackers(new Set(defaults.trackers));
		setCurrentPage(1);
	}

	const toggleStateFilter = (state: TorrentStateFilter) => {
		setSelectedStates((prev) => toggleSetItem(prev, state));
		setCurrentPage(1);
	};

	const toggleCategoryFilter = (category: string) => {
		setSelectedCategories((prev) => toggleSetItem(prev, category));
		setCurrentPage(1);
	};

	const toggleTrackerFilter = (tracker: string) => {
		setSelectedTrackers((prev) => toggleSetItem(prev, tracker));
		setCurrentPage(1);
	};

	const resetFilters = () => {
		setSelectedStates(new Set());
		setSelectedCategories(new Set());
		setSelectedTrackers(new Set());
		setCurrentPage(1);
	};

	const totalActiveFilters =
		selectedStates.size + selectedCategories.size + selectedTrackers.size;

	// Active filters are always listed, even when no torrent matches them
	// anymore (e.g. a saved default category), so they can be unchecked.
	const uniqueCategories = useMemo(() => {
		const cats = new Set<string>(torrents?.map((t) => t.category) || []);
		selectedCategories.forEach((c) => cats.add(c));
		return Array.from(cats).sort();
	}, [torrents, selectedCategories]);

	const uniqueTrackers = useMemo(() => {
		const trackers = new Set<string>(selectedTrackers);
		torrents?.forEach((t) => {
			const host = getTrackerHost(t.tracker);
			if (host) trackers.add(host);
		});
		return Array.from(trackers).sort();
	}, [torrents, selectedTrackers]);

	const currentListSettings: TorrentListDefaults = {
		sortField,
		sortDirection,
		states: Array.from(selectedStates),
		categories: Array.from(selectedCategories),
		trackers: Array.from(selectedTrackers),
	};

	const sortedTorrents = useMemo(() => {
		if (!torrents) return [];
		const query = searchQuery.trim().toLowerCase();
		const filtered = torrents.filter(
			(t) =>
				matchesFilter(t, selectedStates, selectedCategories, selectedTrackers) &&
				(!query || t.name.toLowerCase().includes(query)),
		);
		return filtered.sort((a, b) => {
			const cmp = compareTorrents(a, b, sortField);
			return sortDirection === "asc" ? cmp : -cmp;
		});
	}, [
		torrents,
		searchQuery,
		sortField,
		sortDirection,
		selectedStates,
		selectedCategories,
		selectedTrackers,
	]);

	const totalPages = Math.max(1, Math.ceil(sortedTorrents.length / PAGE_SIZE));
	// The list shrank (torrents deleted or removed elsewhere, finished ones
	// leaving a filter…): stay on its last page rather than an empty one.
	if (currentPage > totalPages) setCurrentPage(totalPages);

	// Only listed torrents stay selected: once deleted, removed by another
	// client or hidden by the search/filters, a torrent must not be counted
	// nor acted on by the selection bar.
	const listedHashes = useMemo(
		() => new Set(sortedTorrents.map((t) => t.hash)),
		[sortedTorrents],
	);
	if (Array.from(selected).some((hash) => !listedHashes.has(hash)))
		setSelected(new Set(Array.from(selected).filter((h) => listedHashes.has(h))));

	const paginatedTorrents = sortedTorrents.slice(
		(currentPage - 1) * PAGE_SIZE,
		currentPage * PAGE_SIZE,
	);

	const handleSort = (field: Columns) => {
		if (sortField === field)
			setSortDirection((dir) => (dir === "asc" ? "desc" : "asc"));
		else {
			setSortField(field);
			setSortDirection("asc");
		}
		setCurrentPage(1);
	};

	const handleSelect = (hash: string, checked: boolean) => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (checked) next.add(hash);
			else next.delete(hash);
			return next;
		});
		setAnchor(hash);
		setCursor(hash);
	};

	const hashesBetween = (from: string, to: string) => {
		const a = sortedTorrents.findIndex((t) => t.hash === from);
		const b = sortedTorrents.findIndex((t) => t.hash === to);
		if (a < 0 || b < 0) return [to];
		return sortedTorrents
			.slice(Math.min(a, b), Math.max(a, b) + 1)
			.map((t) => t.hash);
	};

	/**
	 * Row click, file-manager style: plain click selects only this row,
	 * Ctrl/Cmd+click toggles it, Shift+click selects the range from the anchor.
	 */
	const handleRowClick = (
		hash: string,
		modifiers: { shift: boolean; toggle: boolean },
	) => {
		if (modifiers.shift && anchor) {
			const range = hashesBetween(anchor, hash);
			setSelected((prev) =>
				modifiers.toggle ? new Set([...prev, ...range]) : new Set(range),
			);
		} else if (modifiers.toggle) {
			handleSelect(hash, !selected.has(hash));
			return;
		} else {
			setSelected(new Set([hash]));
			setAnchor(hash);
		}
		setCursor(hash);
	};

	/**
	 * Shift+click on a checkbox: the whole range from the anchor takes the
	 * new state of the clicked box (checked or unchecked), like in a mail
	 * client. Without an anchor it is a plain toggle.
	 */
	const handleCheckboxRange = (hash: string) => {
		const check = !selected.has(hash);
		if (!anchor) {
			handleSelect(hash, check);
			return;
		}
		const range = hashesBetween(anchor, hash);
		setSelected((prev) => {
			const next = new Set(prev);
			for (const h of range) {
				if (check) next.add(h);
				else next.delete(h);
			}
			return next;
		});
		setAnchor(hash);
		setCursor(hash);
	};

	/** Arrow keys: move the selection (or extend it with Shift). */
	const moveSelection = (delta: number, extend: boolean) => {
		if (sortedTorrents.length === 0) return;
		const index = sortedTorrents.findIndex((t) => t.hash === cursor);
		const nextIndex =
			index < 0
				? delta > 0
					? 0
					: sortedTorrents.length - 1
				: Math.min(sortedTorrents.length - 1, Math.max(0, index + delta));
		const hash = sortedTorrents[nextIndex].hash;
		if (extend && anchor) setSelected(new Set(hashesBetween(anchor, hash)));
		else {
			setSelected(new Set([hash]));
			setAnchor(hash);
		}
		setCursor(hash);
		setCurrentPage(Math.floor(nextIndex / PAGE_SIZE) + 1);
	};

	/**
	 * Header checkbox and Ctrl+A: add or remove the torrents of the current
	 * page. The selection made on other pages is kept (Esc clears it all).
	 */
	const pageHashes = paginatedTorrents.map((t) => t.hash);
	const allPageSelected =
		pageHashes.length > 0 && pageHashes.every((hash) => selected.has(hash));
	const handleSelectAll = (checked: boolean) => {
		if (checked) setSelected((prev) => new Set([...prev, ...pageHashes]));
		else
			setSelected((prev) => {
				const next = new Set(prev);
				for (const hash of pageHashes) next.delete(hash);
				return next;
			});
	};

	/**
	 * Every torrent of the filtered list, all pages. Only offered from the
	 * selection bar once the page is selected, so it is never a single slip.
	 */
	const selectAllFiltered = () =>
		setSelected(new Set(sortedTorrents.map((t) => t.hash)));

	const clearSelection = () => {
		setSelected(new Set());
		setAnchor(null);
		setCursor(null);
	};

	return {
		selected,
		clearSelection,
		handleSelect,
		handleSelectAll,
		allPageSelected,
		selectAllFiltered,
		handleRowClick,
		moveSelection,
		handleCheckboxRange,
		cursor,
		sortField,
		sortDirection,
		handleSort,
		currentPage,
		setCurrentPage,
		searchQuery,
		setSearchQuery,
		selectedStates,
		selectedCategories,
		selectedTrackers,
		toggleStateFilter,
		toggleCategoryFilter,
		toggleTrackerFilter,
		resetFilters,
		totalActiveFilters,
		uniqueCategories,
		uniqueTrackers,
		currentListSettings,
		sortedTorrents,
		paginatedTorrents,
		totalPages,
	};
}
