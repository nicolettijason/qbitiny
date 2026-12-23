import {
	lazy,
	Suspense,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import {
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	ArrowUpDownIcon,
	ChevronLeft,
	ChevronRight,
	Download,
	Eye,
	FastForward,
	Filter,
	Keyboard,
	Magnet,
	MoreVertical,
	Plus,
	Pause,
	Pencil,
	Play,
	SlidersHorizontal,
	Rewind,
	Save,
	Search,
	Trash2,
	Upload,
	Users,
	X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuShortcut,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";

import {
	useTorrents,
	usePauseTorrents,
	useResumeTorrents,
	useDeleteTorrents,
	useSetForceStart,
} from "@/hooks/useApi";
import { useStoragePreferences } from "@/hooks/useStoragePreferences";
import { toast } from "@/hooks/use-toast";
import {
	STATE_FILTERS,
	getStateFilterLabel,
	useTorrentListState,
} from "@/hooks/useTorrentListState";
import type {
	Columns,
	ColumnsConfig,
	SortDirection,
	Torrent,
} from "@/types";
import {
	copyToClipboard,
	formatDate,
	formatSize,
	formatTime,
	getTagStyle,
	getStateBarColor,
	getStateColor,
	getStateLabel,
	getStoredTableSettings,
	isForcedState,
	isStoppedState,
	isTypingTarget,
	progressPercent,
} from "@/helpers";
import { Skeleton } from "@/components/ui/skeleton";
import {
	ContextMenu,
	ContextMenuCheckboxItem,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuLabel,
	ContextMenuSeparator,
	ContextMenuShortcut,
	ContextMenuSub,
	ContextMenuSubContent,
	ContextMenuSubTrigger,
	ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { cn } from "@/lib/utils";
import { closeRoute, navigate, useRoute } from "@/lib/router";
import { useTranslation, type PluralKey } from "@/i18n";

import { DeleteTorrentsDialog, type DeleteRequest } from "./DeleteTorrentsDialog";
import { KeyboardShortcutsDialog } from "./KeyboardShortcutsDialog";
import {
	TorrentActionItems,
	type MenuParts,
	type TorrentActionHandlers,
} from "./TorrentActionItems";
import { TorrentEditItems } from "./TorrentEditItems";
import { useTorrentEditActions } from "./useTorrentEditActions";

const dropdownParts: MenuParts = {
	Item: DropdownMenuItem,
	CheckboxItem: DropdownMenuCheckboxItem,
	Separator: DropdownMenuSeparator,
	Shortcut: DropdownMenuShortcut,
	Sub: DropdownMenuSub,
	SubTrigger: DropdownMenuSubTrigger,
	SubContent: DropdownMenuSubContent,
	Label: DropdownMenuLabel,
};

const contextParts: MenuParts = {
	Item: ContextMenuItem,
	CheckboxItem: ContextMenuCheckboxItem,
	Separator: ContextMenuSeparator,
	Shortcut: ContextMenuShortcut,
	Sub: ContextMenuSub,
	SubTrigger: ContextMenuSubTrigger,
	SubContent: ContextMenuSubContent,
	Label: ContextMenuLabel,
};

/** Clicks on controls inside a row must not change the row selection. */
function isInteractiveTarget(target: EventTarget): boolean {
	return (
		target instanceof Element &&
		!!target.closest("button, a, input, [role=checkbox], [role=menuitem]")
	);
}



const TorrentDetailDialog = lazy(() =>
	import("./TorrentDetailDialog").then((m) => ({
		default: m.TorrentDetailDialog,
	})),
);
const EditTorrentsDialog = lazy(() =>
	import("./edit/EditTorrentsDialog").then((m) => ({
		default: m.EditTorrentsDialog,
	})),
);

function SortButton({
	field,
	currentField,
	direction,
	onClick,
	children,
}: {
	field: Columns;
	currentField: Columns;
	direction: SortDirection;
	onClick: () => void;
	children: React.ReactNode;
}) {
	return (
		<button
			onClick={onClick}
			className="flex items-center hover:text-foreground"
		>
			{children}
			{currentField !== field && (
				<ArrowUpDown className="h-4 w-4 ml-1 inline opacity-50" />
			)}
			{currentField === field &&
				(direction === "asc" ? (
					<ArrowUp className="h-4 w-4 ml-1 inline" />
				) : (
					<ArrowDown className="h-4 w-4 ml-1 inline" />
				))}
		</button>
	);
}

// Menu checkbox: keyboard accessible, and the menu stays open on toggle so
// several filters can be picked in a row.
function FilterCheckboxItem({
	label,
	checked,
	onToggle,
	badgeStyle,
}: {
	label: string;
	checked: boolean;
	onToggle: () => void;
	badgeStyle?: React.CSSProperties;
}) {
	const { t } = useTranslation();
	return (
		<DropdownMenuCheckboxItem
			checked={checked}
			onCheckedChange={onToggle}
			onSelect={(e) => e.preventDefault()}
		>
			{badgeStyle ? (
				<span className="text-xs rounded px-2 py-0.5" style={badgeStyle}>
					{label}
				</span>
			) : (
				<span className="truncate">{label || t("filters.noCategory")}</span>
			)}
		</DropdownMenuCheckboxItem>
	);
}

export function TorrentsView() {
	const { t, tp } = useTranslation();
	const { data: torrents, isLoading } = useTorrents();
	const pauseMutation = usePauseTorrents();
	const resumeMutation = useResumeTorrents();
	const forceStartMutation = useSetForceStart();
	const deleteMutation = useDeleteTorrents();
	const { handlers: editHandlers, dialogs: editDialogs } =
		useTorrentEditActions();

	// Every action confirms what happened, with the same verb as its button.
	const feedback = (key: PluralKey, count: number) => ({
		onSuccess: () => toast.success(tp(key, count)),
		onError: () => toast.error(t("torrents.actionFailed")),
	});
	const pauseTorrents = (hashes: string[]) =>
		pauseMutation.mutate(hashes, feedback("torrents.paused", hashes.length));
	const resumeTorrents = (hashes: string[]) =>
		resumeMutation.mutate(hashes, feedback("torrents.resumed", hashes.length));
	const setForceStart = (hashes: string[], forceStart: boolean) =>
		forceStartMutation.mutate(
			{ hashes, forceStart },
			feedback(
				forceStart ? "torrents.forceStarted" : "torrents.forceStopped",
				hashes.length,
			),
		);

	// The open torrent lives in the URL (#/torrents/<hash>), so it can be
	// linked and the Back button closes it. Only the hash is kept: the dialog
	// always gets the up-to-date torrent from the synced list, so speeds,
	// progress, state… stay live.
	const { torrent: detailHash } = useRoute();
	const setDetailHash = (hash: string | null) =>
		hash
			? navigate({ tab: "torrents", torrent: hash })
			: closeRoute({ tab: "torrents" });
	const detailTorrent =
		(detailHash && torrents?.find((t) => t.hash === detailHash)) || null;
	// Unknown or removed meanwhile (e.g. from another client): drop it from
	// the URL. The dialog is already closed since detailTorrent is null.
	const staleDetail = !!detailHash && !!torrents && !detailTorrent;
	useEffect(() => {
		if (staleDetail) navigate({ tab: "torrents" }, { replace: true });
	}, [staleDetail]);
	// The detail dialog is lazy-loaded on first open, then stays mounted so
	// its close animation still plays.
	const [detailDialogLoaded, setDetailDialogLoaded] = useState(false);
	const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(
		null,
	);
	if (detailTorrent && !detailDialogLoaded) setDetailDialogLoaded(true);
	// Edit dialog: also lazy-loaded on first open.
	const [editHashes, setEditHashes] = useState<string[] | null>(null);
	const [editDialogLoaded, setEditDialogLoaded] = useState(false);
	if (editHashes && !editDialogLoaded) setEditDialogLoaded(true);
	const {
		sizeUnit,
		tableViewSettings,
		torrentListDefaults,
		setTorrentListDefaults,
	} = useStoragePreferences();
	// Read on every render: the list stays mounted while the columns are
	// changed in the settings.
	const tableSettings: ColumnsConfig = getStoredTableSettings(tableViewSettings);
	const {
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
	} = useTorrentListState(torrents, torrentListDefaults);

	const selectedTorrents = sortedTorrents.filter((torrent) =>
		selected.has(torrent.hash),
	);
	const [shortcutsOpen, setShortcutsOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const searchInputRef = useRef<HTMLInputElement>(null);

	const handleCopyMagnet = async (torrent: Torrent) => {
		if (await copyToClipboard(torrent.magnet_uri))
			toast.success(t("common.magnetCopied"));
		else toast.error(t("common.magnetCopyFailed"));
	};

	const handleSaveAsDefault = () => {
		setTorrentListDefaults(currentListSettings);
		toast.success(t("defaults.saved"));
	};

	const handlePause = () => {
		pauseTorrents(Array.from(selected));
		clearSelection();
	};

	const handleResume = () => {
		resumeTorrents(Array.from(selected));
		clearSelection();
	};

	const handleForceStart = (forceStart: boolean) => {
		setForceStart(Array.from(selected), forceStart);
		clearSelection();
	};

	// Every removal asks for confirmation first (see DeleteTorrentsDialog).
	const requestDelete = (hashes: string[], deleteFiles: boolean) =>
		setDeleteRequest({ hashes, deleteFiles });

	const handleDelete = (deleteFiles: boolean) =>
		requestDelete(Array.from(selected), deleteFiles);

	const confirmDelete = (hashes: string[], deleteFiles: boolean) => {
		deleteMutation.mutate(
			{ hashes, deleteFiles },
			feedback(
				deleteFiles ? "torrents.deletedWithFiles" : "torrents.deleted",
				hashes.length,
			),
		);
		if (hashes.some((hash) => selected.has(hash))) clearSelection();
		if (detailHash && hashes.includes(detailHash)) setDetailHash(null);
		setDeleteRequest(null);
	};

	const actionHandlers: TorrentActionHandlers = {
		...editHandlers,
		onDetails: setDetailHash,
		onCopyMagnet: handleCopyMagnet,
		onPause: pauseTorrents,
		onResume: resumeTorrents,
		onForceStart: setForceStart,
		onDelete: requestDelete,
		onEdit: setEditHashes,
	};

	// Keyboard shortcuts of the list (see KeyboardShortcutsDialog). Only while
	// the list is visible, nothing is being typed and no dialog/menu is open.
	const handleShortcut = useEffectEvent((e: KeyboardEvent) => {
		if (!rootRef.current || rootRef.current.offsetParent === null) return;
		if (isTypingTarget(e.target) || e.altKey) return;
		if (document.querySelector("[role=dialog], [role=menu]")) return;
		const mod = e.ctrlKey || e.metaKey;
		const hashes = selectedTorrents.map((torrent) => torrent.hash);
		let handled = true;
		if (e.key === "/" && !mod) searchInputRef.current?.focus();
		else if (e.key === "?") setShortcutsOpen(true);
		else if (mod && e.key.toLowerCase() === "a") handleSelectAll(true);
		else if (mod) handled = false;
		else if (e.key === "ArrowDown") moveSelection(1, e.shiftKey);
		else if (e.key === "ArrowUp") moveSelection(-1, e.shiftKey);
		else if (e.key === "Escape" && selected.size > 0) clearSelection();
		else if (e.key === "Enter" && hashes.length === 1) setDetailHash(hashes[0]);
		else if (e.key === " " && hashes.length > 0) {
			if (selectedTorrents.some((torrent) => !isStoppedState(torrent.state)))
				pauseTorrents(hashes);
			else resumeTorrents(hashes);
		} else if (e.key === "Delete" && hashes.length > 0)
			requestDelete(hashes, e.shiftKey);
		else if (e.key.toLowerCase() === "e" && !e.shiftKey && hashes.length > 0)
			setEditHashes(hashes);
		else handled = false;
		if (handled) e.preventDefault();
	});
	useEffect(() => {
		window.addEventListener("keydown", handleShortcut);
		return () => window.removeEventListener("keydown", handleShortcut);
	}, []);

	const orderedFields = Object.keys(tableSettings).sort((a, b) => {
		const orderA = tableSettings[a as keyof ColumnsConfig]?.order ?? 0;
		const orderB = tableSettings[b as keyof ColumnsConfig]?.order ?? 0;
		return orderA - orderB;
	}) as Columns[];

	const cellRenderers: Record<Columns, (torrent: Torrent) => React.ReactNode> =
		{
			name: (torrent) => (
				<div className="text-xs truncate">{torrent.name}</div>
			),
			state: (torrent) => (
				<span
					className={`text-xs ${getStateColor(torrent.state, torrent.completion_on)}`}
				>
					{getStateLabel(torrent.state, torrent.completion_on, t)}
				</span>
			),
			progress: (torrent) => {
				const pct = progressPercent(torrent.progress);
				const barColor = getStateBarColor(torrent.state, torrent.completion_on);
				return (
					<div className="flex items-center gap-2">
						<div className="w-16 h-1.5 bg-secondary rounded-full overflow-hidden">
							<div
								className={`h-full ${barColor} transition-all`}
								style={{ width: `${pct}%` }}
							/>
						</div>
						<span className="text-xs">{pct}%</span>
					</div>
				);
			},
			size: (torrent) => (
				<span className="text-sm">{formatSize(torrent.size, sizeUnit)}</span>
			),
			// Idle speeds are dimmed so the transfers that move stand out.
			dlspeed: (torrent) => (
				<div
					className={cn(
						"flex items-center gap-1",
						!torrent.dlspeed && "text-muted-foreground/70",
					)}
				>
					<Download
						className={cn("h-3 w-3", torrent.dlspeed && "text-state-downloading")}
					/>
					{formatSize(torrent.dlspeed, sizeUnit)}/s
				</div>
			),
			upspeed: (torrent) => (
				<div
					className={cn(
						"flex items-center gap-1",
						!torrent.upspeed && "text-muted-foreground/70",
					)}
				>
					<Upload
						className={cn("h-3 w-3", torrent.upspeed && "text-state-seeding")}
					/>
					{formatSize(torrent.upspeed, sizeUnit)}/s
				</div>
			),
			eta: (torrent) => (
				<span className="text-sm">{formatTime(torrent.eta)}</span>
			),
			ratio: (torrent) => (
				<span className="text-sm">{torrent.ratio.toFixed(2)}</span>
			),
			num_seeds: (torrent) => (
				<span className="text-sm">
					{torrent.num_seeds + "(" + torrent.num_complete + ")"}
				</span>
			),
			num_leechs: (torrent) => (
				<span className="text-sm">
					{torrent.num_leechs + "(" + torrent.num_incomplete + ")"}
				</span>
			),
			added_on: (torrent) => (
				<span className="text-sm">{formatDate(torrent.added_on)}</span>
			),
			uploaded: (torrent) => (
				<span className="text-sm">
					{formatSize(torrent.uploaded, sizeUnit)}
				</span>
			),
			uploaded_session: (torrent) => (
				<span className="text-sm">
					{formatSize(torrent.uploaded_session, sizeUnit)}
				</span>
			),
			tracker: (torrent) => {
				let host = torrent.tracker;
				try {
					host = new URL(torrent.tracker).hostname;
				} catch {
					/* keep raw */
				}
				return <span className="text-sm">{host}</span>;
			},
			category: (torrent) => (
				<span
					className="text-sm rounded-lg px-2 py-1"
					style={getTagStyle(torrent.category)}
				>
					{torrent.category || "--"}
				</span>
			),
		};

	if (isLoading)
		return (
			<div className="space-y-3">
				{/* Search bar with filter — disabled while loading */}
				<div className="flex gap-2 items-center">
					<div className="relative flex-1">
						<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
						<input
							disabled
							className="w-full h-10 pl-9 pr-8 py-2 text-sm rounded-md border border-input bg-muted text-muted-foreground cursor-not-allowed opacity-60"
							placeholder={t("torrents.filterPlaceholder")}
							value=""
							onChange={() => {}}
						/>
					</div>
					<Button variant="outline" disabled className="gap-2 h-10 px-3">
						<Filter className="h-4 w-4" />
						<span className="hidden sm:inline">{t("filters.title")}</span>
					</Button>
				</div>
				{/* Desktop skeleton table */}
				<div className="hidden md:block">
					<Card>
						<CardContent className="p-0">
							<div className="overflow-x-auto">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead className="w-[40px]">
												<Skeleton className="h-4 w-4" />
											</TableHead>
											{Array.from({ length: 6 }).map((_, i) => (
												<TableHead key={i}>
													<Skeleton className="h-4 w-20" />
												</TableHead>
											))}
											<TableHead />
										</TableRow>
									</TableHeader>
									<TableBody>
										{Array.from({ length: 8 }).map((_, i) => (
											<TableRow key={i}>
												<TableCell>
													<Skeleton className="h-4 w-4" />
												</TableCell>
												<TableCell>
													<Skeleton className="h-4 w-56" />
												</TableCell>
												<TableCell>
													<Skeleton className="h-4 w-16" />
												</TableCell>
												<TableCell>
													<div className="flex items-center gap-2">
														<Skeleton className="h-1.5 w-16 rounded-full" />
														<Skeleton className="h-4 w-8" />
													</div>
												</TableCell>
												<TableCell>
													<Skeleton className="h-4 w-16" />
												</TableCell>
												<TableCell>
													<Skeleton className="h-4 w-16" />
												</TableCell>
												<TableCell>
													<Skeleton className="h-4 w-10" />
												</TableCell>
												<TableCell>
													<div className="flex items-center gap-1">
														<Skeleton className="h-8 w-8 rounded-md" />
														<Skeleton className="h-8 w-8 rounded-md" />
														<Skeleton className="h-8 w-8 rounded-md" />
													</div>
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						</CardContent>
					</Card>
				</div>

				{/* Mobile skeleton cards */}
				<div className="md:hidden space-y-1.5">
					{Array.from({ length: 5 }).map((_, i) => (
						<div key={i} className="rounded-xl border bg-card">
							{/* Top bar */}
							<div className="flex items-center gap-2 px-3 pt-3 pb-1">
								<Skeleton className="h-4 w-4 rounded flex-shrink-0" />
								<Skeleton className="h-4 flex-1 max-w-[200px]" />
								<Skeleton className="h-8 w-8 rounded-full flex-shrink-0" />
							</div>
							{/* Progress bar */}
							<div className="mx-3 mt-1">
								<Skeleton className="h-1 w-full rounded-full" />
							</div>
							{/* Stats row */}
							<div className="flex items-center gap-3 px-3 py-2">
								<Skeleton className="h-3 w-16" />
								<Skeleton className="h-3 w-8" />
								<Skeleton className="h-3 w-12" />
							</div>
							{/* Bottom row */}
							<div className="flex items-center justify-between border-t border-border/50 px-3 py-1.5">
								<div className="flex items-center gap-3">
									<Skeleton className="h-3 w-16" />
									<Skeleton className="h-3 w-16" />
									<Skeleton className="h-3 w-10" />
								</div>
								<div className="flex items-center gap-1">
									<Skeleton className="h-7 w-7 rounded-md" />
									<Skeleton className="h-7 w-7 rounded-md" />
									<Skeleton className="h-7 w-7 rounded-md" />
								</div>
							</div>
						</div>
					))}
				</div>
			</div>
		);
	if (!torrents || torrents.length === 0)
		return (
			<div className="mx-auto max-w-md py-16 px-4 text-center flex flex-col items-center gap-4">
				<div className="rounded-full bg-muted p-4">
					<Magnet className="h-8 w-8 text-muted-foreground" />
				</div>
				<div className="space-y-1.5">
					<h2 className="text-lg font-semibold">{t("torrents.emptyTitle")}</h2>
					<p className="text-sm text-muted-foreground">{t("torrents.emptyHint")}</p>
				</div>
				<Button onClick={() => navigate({ tab: "add" })}>
					<Plus className="h-4 w-4" />
					{t("torrents.emptyAction")}
				</Button>
			</div>
		);

	return (
		<div className="space-y-3" ref={rootRef}>
			{/* Search bar with filter */}
			<div className="flex gap-2 items-center">
				<div className="relative flex-1">
					<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
					<input
						ref={searchInputRef}
						type="search"
						aria-label={t("torrents.filterPlaceholder")}
						className="w-full h-10 pl-9 pr-8 py-2 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring [&::-webkit-search-cancel-button]:hidden"
						placeholder={t("torrents.filterPlaceholder")}
						value={searchQuery}
						onChange={(e) => {
							setSearchQuery(e.target.value);
							setCurrentPage(1);
						}}
					/>
					{searchQuery && (
						<button
							className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
							onClick={() => setSearchQuery("")}
							aria-label={t("torrents.clearFilter")}
						>
							<X className="h-4 w-4" />
						</button>
					)}
				</div>
				<DropdownMenu>
					<DropdownMenuTrigger asChild className="h-full">
						<Button
							variant="outline"
							className="gap-2 h-10 px-3"
							aria-label={
								totalActiveFilters === 0
									? t("filters.title")
									: tp("filters.active", totalActiveFilters)
							}
						>
							<Filter className="h-4 w-4" />
							<span className="hidden sm:inline">
								{totalActiveFilters === 0
									? t("filters.title")
									: tp("filters.active", totalActiveFilters)}
							</span>
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-64">
						{/* State section */}
						<DropdownMenuLabel className="text-xs text-muted-foreground">
							{t("filters.state")}
						</DropdownMenuLabel>
						{STATE_FILTERS.map((state) => (
							<FilterCheckboxItem
								key={state}
								label={getStateFilterLabel(state, t)}
								checked={selectedStates.has(state)}
								onToggle={() => toggleStateFilter(state)}
							/>
						))}

						{uniqueCategories.length > 0 && (
							<>
								<DropdownMenuSeparator />
								<DropdownMenuLabel className="text-xs text-muted-foreground">
									{t("filters.categories")}
								</DropdownMenuLabel>
								{uniqueCategories.map((category) => (
									<FilterCheckboxItem
										key={category}
										label={category}
										checked={selectedCategories.has(category)}
										onToggle={() => toggleCategoryFilter(category)}
										badgeStyle={getTagStyle(category)}
									/>
								))}
							</>
						)}

						{uniqueTrackers.length > 0 && (
							<>
								<DropdownMenuSeparator />
								<DropdownMenuLabel className="text-xs text-muted-foreground">
									{t("filters.trackers")}
								</DropdownMenuLabel>
								<div className="max-h-40 overflow-y-auto">
									{uniqueTrackers.map((tracker) => (
										<FilterCheckboxItem
											key={tracker}
											label={tracker}
											checked={selectedTrackers.has(tracker)}
											onToggle={() => toggleTrackerFilter(tracker)}
										/>
									))}
								</div>
							</>
						)}

						<DropdownMenuSeparator />
						{totalActiveFilters > 0 && (
							<DropdownMenuItem
								className="justify-center text-xs"
								onSelect={(e) => {
									e.preventDefault();
									resetFilters();
								}}
							>
								{t("filters.reset")}
							</DropdownMenuItem>
						)}
						<DropdownMenuItem
							className="justify-center text-xs"
							onSelect={handleSaveAsDefault}
						>
							<Save className="h-3.5 w-3.5" />
							{t("filters.saveAsDefault")}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
				<Button
					variant="ghost"
					size="icon"
					className="hidden md:inline-flex h-10 w-10 text-muted-foreground"
					onClick={() => setShortcutsOpen(true)}
					title={t("shortcuts.title")}
					aria-label={t("shortcuts.title")}
				>
					<Keyboard className="h-4 w-4" />
				</Button>
			</div>

			{/* Floating selection bar: it must not push the list down, or the
			    rows would move between the two clicks of a double-click. */}
			{selected.size > 0 && (
				<div
					role="toolbar"
					aria-label={tp("torrents.selected", selected.size)}
					className="fixed z-30 bottom-20 md:bottom-6 left-1/2 md:left-[calc(50%+6rem)] -translate-x-1/2 max-w-[calc(100vw-2rem)] md:max-w-[calc(100vw-15rem)] flex items-center gap-1 p-1.5 pl-3 rounded-xl border bg-popover text-popover-foreground shadow-lg overflow-x-auto animate-in fade-in-0 slide-in-from-bottom-2"
				>
					<span className="text-sm font-medium whitespace-nowrap mr-1">
						{tp("torrents.selected", selected.size)}
					</span>
					{/* The header checkbox and Ctrl+A only take the page; going
					    further is this explicit second step. */}
					{allPageSelected && selected.size < sortedTorrents.length && (
						<Button
							variant="link"
							size="sm"
							className="px-1.5 whitespace-nowrap text-state-downloading underline underline-offset-4"
							onClick={selectAllFiltered}
						>
							{tp("torrents.selectAllFiltered", sortedTorrents.length)}
						</Button>
					)}
					<Button
						variant="ghost"
						size="sm"
						title={t("common.resume")}
						aria-label={t("common.resume")}
						onClick={handleResume}
					>
						<Play className="h-4 w-4" />
						<span className="hidden sm:inline">{t("common.resume")}</span>
					</Button>
					<Button
						variant="ghost"
						size="sm"
						title={t("common.forceStart")}
						aria-label={t("common.forceStart")}
						onClick={() => handleForceStart(true)}
					>
						<FastForward className="h-4 w-4" />
						<span className="hidden sm:inline">{t("common.forceStart")}</span>
					</Button>
					<Button
						variant="ghost"
						size="sm"
						title={t("common.pause")}
						aria-label={t("common.pause")}
						onClick={handlePause}
					>
						<Pause className="h-4 w-4" />
						<span className="hidden sm:inline">{t("common.pause")}</span>
					</Button>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								variant="ghost"
								size="sm"
								title={t("edit.menu")}
								aria-label={t("edit.menu")}
							>
								<Pencil className="h-4 w-4" />
								<span className="hidden sm:inline">{t("edit.menu")}</span>
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent side="top" className="min-w-56">
							<TorrentEditItems
								targets={selectedTorrents}
								parts={dropdownParts}
								handlers={editHandlers}
								flat
							/>
							<DropdownMenuSeparator />
							<DropdownMenuItem
								onSelect={() => setEditHashes(Array.from(selected))}
							>
								<SlidersHorizontal />
								{t("edit.allOptions")}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
					<Button
						variant="ghost"
						size="sm"
						title={t("common.delete")}
						aria-label={t("common.delete")}
						onClick={() => handleDelete(false)}
					>
						<Trash2 className="h-4 w-4" />
						<span className="hidden sm:inline">{t("common.delete")}</span>
					</Button>
					<Button
						variant="ghost"
						size="sm"
						title={t("common.deleteWithFiles")}
						aria-label={t("common.deleteWithFiles")}
						className="text-destructive hover:text-destructive"
						onClick={() => handleDelete(true)}
					>
						<Trash2 className="h-4 w-4" />
						<span className="hidden sm:inline">{t("common.deleteWithFiles")}</span>
					</Button>
					<Button
						variant="ghost"
						size="icon"
						className="h-8 w-8 shrink-0"
						onClick={clearSelection}
						title={t("shortcuts.clearSelection")}
						aria-label={t("shortcuts.clearSelection")}
					>
						<X className="h-4 w-4" />
					</Button>
				</div>
			)}

			{/* Mobile Sort Dropdown */}
			<div className="md:hidden flex items-center justify-between">
				<span className="text-sm text-muted-foreground">
					{tp("torrents.count", sortedTorrents.length)}
				</span>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="outline" size="sm">
							<ArrowUpDownIcon className="h-4 w-4 mr-2" />
							{t("common.sortBy", { field: t(`columns.${sortField}`) })}
							{sortDirection === "asc" ? " ↑" : " ↓"}
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						{orderedFields.map((field) => {
							if (!tableSettings[field as keyof ColumnsConfig]?.active)
								return null;
							return (
								<DropdownMenuItem key={field} onClick={() => handleSort(field)}>
									{t(`columns.${field}`)}{" "}
									{sortField === field && (sortDirection === "asc" ? "↑" : "↓")}
								</DropdownMenuItem>
							);
						})}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			{sortedTorrents.length === 0 && (
				<div className="rounded-xl border border-dashed py-12 px-4 text-center flex flex-col items-center gap-3">
					<p className="font-medium">{t("torrents.noMatch")}</p>
					<p className="text-sm text-muted-foreground">
						{t("torrents.noMatchHint")}
					</p>
					<div className="flex flex-wrap justify-center gap-2">
						{searchQuery && (
							<Button variant="outline" size="sm" onClick={() => setSearchQuery("")}>
								{t("torrents.clearFilter")}
							</Button>
						)}
						{totalActiveFilters > 0 && (
							<Button variant="outline" size="sm" onClick={resetFilters}>
								{t("filters.reset")}
							</Button>
						)}
					</div>
				</div>
			)}

			{/* Desktop Table */}
			<div className={sortedTorrents.length === 0 ? "hidden" : "hidden md:block"}>
				<Card>
					<CardContent className="p-0">
						<div className="overflow-x-auto">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead className="w-[40px]">
											<Checkbox
												checked={allPageSelected}
												onCheckedChange={handleSelectAll}
												aria-label={t("torrents.selectAll")}
											/>
										</TableHead>
										{orderedFields.map((field) => {
											if (!tableSettings[field as keyof ColumnsConfig]?.active)
												return null;
											return (
												<TableHead
													key={field}
													className={field === "name" ? "w-full" : "whitespace-nowrap"}
													aria-sort={
														sortField === field
															? sortDirection === "asc"
																? "ascending"
																: "descending"
															: undefined
													}
												>
													<SortButton
														field={field}
														currentField={sortField}
														direction={sortDirection}
														onClick={() => handleSort(field)}
													>
														{t(`columns.${field}`)}
													</SortButton>
												</TableHead>
											);
										})}
										<TableHead className="w-12" />
									</TableRow>
								</TableHeader>
								<TableBody>
									{paginatedTorrents.map((torrent) => {
										const isSelected = selected.has(torrent.hash);
										// Right-click on a row of a multi-selection acts on the
										// whole selection, otherwise on this row only.
										const menuTargets =
											isSelected && selectedTorrents.length > 1
												? selectedTorrents
												: [torrent];
										return (
											<ContextMenu key={torrent.hash}>
												<ContextMenuTrigger asChild>
													<TableRow
														data-state={isSelected ? "selected" : undefined}
														aria-selected={isSelected}
														className={cn(
															"cursor-default select-none",
															cursor === torrent.hash &&
																"outline-2 -outline-offset-2 outline-ring/60",
														)}
														onMouseDown={(e) => {
															// Shift+click must not select the page text.
															if (e.shiftKey) e.preventDefault();
														}}
														onClick={(e) => {
															if (isInteractiveTarget(e.target)) return;
															handleRowClick(torrent.hash, {
																shift: e.shiftKey,
																toggle: e.ctrlKey || e.metaKey,
															});
														}}
														onDoubleClick={(e) => {
															if (isInteractiveTarget(e.target)) return;
															setDetailHash(torrent.hash);
														}}
														onContextMenu={() => {
															if (!isSelected)
																handleRowClick(torrent.hash, {
																	shift: false,
																	toggle: false,
																});
														}}
													>
														<TableCell>
															<Checkbox
																checked={isSelected}
																onClick={(e) => {
																	// Shift: select the range, not just this box.
																	if (!e.shiftKey) return;
																	e.preventDefault();
																	handleCheckboxRange(torrent.hash);
																}}
																onCheckedChange={(checked) =>
																	handleSelect(torrent.hash, !!checked)
																}
																aria-label={t("torrents.select", { name: torrent.name })}
															/>
														</TableCell>
														{orderedFields.map((field) => {
															if (!tableSettings[field].active) return null;
															return (
																<TableCell
																	key={field}
																	title={field === "name" ? torrent.name : undefined}
																	className={
																		field === "name"
																			? "w-full max-w-0 min-w-60"
																			: "whitespace-nowrap tabular-nums"
																	}
																>
																	{cellRenderers[field](torrent)}
																</TableCell>
															);
														})}
														<TableCell>
															<DropdownMenu>
																<DropdownMenuTrigger asChild>
																	<Button
																		variant="ghost"
																		size="icon"
																		className="h-8 w-8"
																		aria-label={t("torrents.actionsFor", {
																			name: torrent.name,
																		})}
																	>
																		<MoreVertical className="h-4 w-4" />
																	</Button>
																</DropdownMenuTrigger>
																<DropdownMenuContent align="end" className="min-w-56">
																	<TorrentActionItems
																		targets={[torrent]}
																		parts={dropdownParts}
																		handlers={actionHandlers}
																	/>
																</DropdownMenuContent>
															</DropdownMenu>
														</TableCell>
													</TableRow>
												</ContextMenuTrigger>
												<ContextMenuContent className="min-w-56">
													{menuTargets.length > 1 && (
														<>
															<ContextMenuLabel className="text-xs text-muted-foreground">
																{tp("torrents.selected", menuTargets.length)}
															</ContextMenuLabel>
															<ContextMenuSeparator />
														</>
													)}
													<TorrentActionItems
														targets={menuTargets}
														parts={contextParts}
														handlers={actionHandlers}
													/>
												</ContextMenuContent>
											</ContextMenu>
										);
									})}
								</TableBody>
							</Table>
						</div>
					</CardContent>
				</Card>
			</div>

			{/* Mobile Cards */}
			<div className="md:hidden space-y-1.5">
				{paginatedTorrents.map((torrent) => {
					const isActive = !isStoppedState(torrent.state);
					const isForced = isForcedState(torrent.state);
					const progressPct = progressPercent(torrent.progress);
					const barColor = getStateBarColor(
						torrent.state,
						torrent.completion_on,
					);
					const stateColor = getStateColor(
						torrent.state,
						torrent.completion_on,
					);

					return (
						<div
							key={torrent.hash}
							className={`rounded-xl border bg-card transition-colors ${selected.has(torrent.hash) ? "border-primary/60 bg-primary/5" : "border-border"}`}
						>
							{/* Top: checkbox + name + play/pause */}
							<div className="flex items-center gap-2 px-3 pt-3 pb-1">
								<Checkbox
									checked={selected.has(torrent.hash)}
									onClick={(e) => {
										if (!e.shiftKey) return;
										e.preventDefault();
										handleCheckboxRange(torrent.hash);
									}}
									onCheckedChange={(checked) =>
										handleSelect(torrent.hash, !!checked)
									}
									className="flex-shrink-0"
									aria-label={t("torrents.select", { name: torrent.name })}
								/>
								<button
									type="button"
									className="font-medium text-sm truncate min-w-0 flex-1 text-left cursor-pointer leading-tight rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
									onClick={() => setDetailHash(torrent.hash)}
								>
									{torrent.name}
								</button>
								<Button
									variant="ghost"
									size="icon"
									className="h-10 w-10 flex-shrink-0 rounded-full"
									aria-label={isActive ? t("common.pause") : t("common.resume")}
									onClick={() =>
										isActive
											? pauseTorrents([torrent.hash])
											: resumeTorrents([torrent.hash])
									}
								>
									{isActive ? (
										<Pause className="h-4 w-4" />
									) : (
										<Play className="h-4 w-4" />
									)}
								</Button>
							</div>

							{/* Progress bar */}
							<div className="mx-3 mt-1 h-1 rounded-full bg-secondary overflow-hidden">
								<div
									className={`h-full rounded-full transition-all ${barColor}`}
									style={{ width: `${progressPct}%` }}
								/>
							</div>

							{/* Stats row */}
							<div className="flex items-center gap-3 px-3 py-2 text-[11px] text-muted-foreground">
								<span className={`font-medium ${stateColor}`}>
									{getStateLabel(torrent.state, torrent.completion_on, t)}
								</span>
								<span className="tabular-nums">{progressPct}%</span>
								<span>{formatSize(torrent.size, sizeUnit)}</span>
								{torrent.category ? (
									<span
										className="rounded px-1.5 py-0.5 font-medium text-[10px]"
										style={getTagStyle(torrent.category)}
									>
										{torrent.category}
									</span>
								) : null}
							</div>

							{/* Bottom: speeds + actions */}
							<div className="flex items-center justify-between gap-2 border-t border-border/50 pl-3 pr-1">
								<div className="flex items-center gap-x-3 flex-wrap min-w-0 text-[11px] text-muted-foreground">
									<span
										className={cn(
											"flex items-center gap-1",
											!torrent.dlspeed && "text-muted-foreground/70",
										)}
									>
										<Download
											className={cn(
												"h-3 w-3",
												torrent.dlspeed && "text-state-downloading",
											)}
										/>
										<span className="tabular-nums">
											{formatSize(torrent.dlspeed, sizeUnit)}/s
										</span>
									</span>
									<span
										className={cn(
											"flex items-center gap-1",
											!torrent.upspeed && "text-muted-foreground/70",
										)}
									>
										<Upload
											className={cn(
												"h-3 w-3",
												torrent.upspeed && "text-state-seeding",
											)}
										/>
										<span className="tabular-nums">
											{formatSize(torrent.upspeed, sizeUnit)}/s
										</span>
									</span>
									<span className="flex items-center gap-1">
										<Users className="h-3 w-3" />
										<span>
											{torrent.num_seeds}/{torrent.num_leechs}
										</span>
									</span>
								</div>
								<div className="flex items-center">
									<Button
										variant="ghost"
										size="icon"
										className="h-10 w-10"
										onClick={() => setDetailHash(torrent.hash)}
										aria-label={t("common.details")}
									>
										<Eye className="h-4 w-4" />
									</Button>
									<Button
										variant="ghost"
										size="icon"
										className="h-10 w-10 flex-shrink-0"
										onClick={() =>
											setForceStart([torrent.hash], !isForced)
										}
										title={
											isForced ? t("common.disableForceStart") : t("common.enableForceStart")
										}
										aria-label={
											isForced ? t("common.disableForceStart") : t("common.enableForceStart")
										}
									>
										{isForced ? (
											<Rewind className="h-4 w-4" />
										) : (
											<FastForward className="h-4 w-4" />
										)}
									</Button>
									{torrent.magnet_uri && (
										<Button
											variant="ghost"
											size="icon"
											className="h-10 w-10"
											onClick={() => handleCopyMagnet(torrent)}
											title={t("common.copyMagnet")}
											aria-label={t("common.copyMagnet")}
										>
											<Magnet className="h-4 w-4" />
										</Button>
									)}
									<Button
										variant="ghost"
										size="icon"
										className="h-10 w-10 hover:text-destructive"
										onClick={() => requestDelete([torrent.hash], false)}
										title={t("common.delete")}
										aria-label={t("common.delete")}
									>
										<Trash2 className="h-4 w-4" />
									</Button>
								</div>
							</div>
						</div>
					);
				})}
			</div>

			{selected.size > 0 && <div className="h-14" aria-hidden="true" />}

			{/* Pagination */}
			{totalPages > 1 && (
				<div className="flex items-center justify-between px-2">
					<div className="text-sm text-muted-foreground">
						{tp("torrents.count", sortedTorrents.length)}
					</div>
					<div className="flex items-center gap-2">
						<Button
							variant="outline"
							size="sm"
							onClick={() => setCurrentPage((p) => p - 1)}
							disabled={currentPage === 1}
							aria-label={t("torrents.previousPage")}
						>
							<ChevronLeft className="h-4 w-4" />
						</Button>
						<span className="text-sm">
							{currentPage} / {totalPages}
						</span>
						<Button
							variant="outline"
							size="sm"
							onClick={() => setCurrentPage((p) => p + 1)}
							disabled={currentPage === totalPages}
							aria-label={t("torrents.nextPage")}
						>
							<ChevronRight className="h-4 w-4" />
						</Button>
					</div>
				</div>
			)}

			{detailDialogLoaded && (
				<Suspense fallback={null}>
					<TorrentDetailDialog
						torrent={detailTorrent}
						open={!!detailTorrent}
						onOpenChange={(open) => !open && setDetailHash(null)}
						onPause={(hash) => pauseTorrents([hash])}
						onResume={(hash) => resumeTorrents([hash])}
						onForceStartChange={(hash, forceStart) =>
							setForceStart([hash], forceStart)
						}
						onDelete={(hash, deleteFiles) => requestDelete([hash], deleteFiles)}
					/>
				</Suspense>
			)}

			<KeyboardShortcutsDialog
				open={shortcutsOpen}
				onOpenChange={setShortcutsOpen}
			/>

			<DeleteTorrentsDialog
				request={deleteRequest}
				torrents={torrents}
				onCancel={() => setDeleteRequest(null)}
				onConfirm={confirmDelete}
			/>
			{editDialogs}
			{editDialogLoaded && (
				<Suspense fallback={null}>
					<EditTorrentsDialog
						hashes={editHashes}
						torrents={torrents}
						onClose={() => setEditHashes(null)}
					/>
				</Suspense>
			)}
		</div>
	);
}
