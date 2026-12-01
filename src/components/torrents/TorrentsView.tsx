import { lazy, Suspense, useState } from "react";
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
	Magnet,
	MoreVertical,
	Pause,
	Play,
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
	getStateColor,
	getStateLabel,
	getStoredTableSettings,
	isForcedState,
	isStoppedState,
} from "@/helpers";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";

import { DeleteTorrentsDialog, type DeleteRequest } from "./DeleteTorrentsDialog";

const TorrentDetailDialog = lazy(() =>
	import("./TorrentDetailDialog").then((m) => ({
		default: m.TorrentDetailDialog,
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

	// Only the hash is kept: the dialog always gets the up-to-date torrent
	// from the synced list, so speeds, progress, state… stay live.
	const [detailHash, setDetailHash] = useState<string | null>(null);
	const detailTorrent =
		(detailHash && torrents?.find((t) => t.hash === detailHash)) || null;
	// Removed meanwhile (e.g. from another client): close the dialog.
	if (detailHash && torrents && !detailTorrent) setDetailHash(null);
	// The detail dialog is lazy-loaded on first open, then stays mounted so
	// its close animation still plays.
	const [detailDialogLoaded, setDetailDialogLoaded] = useState(false);
	const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(
		null,
	);
	if (detailTorrent && !detailDialogLoaded) setDetailDialogLoaded(true);
	const {
		sizeUnit,
		tableViewSettings,
		torrentListDefaults,
		setTorrentListDefaults,
	} = useStoragePreferences();
	const [tableSettings] = useState<ColumnsConfig>(() =>
		getStoredTableSettings(tableViewSettings),
	);
	const {
		selected,
		clearSelection,
		handleSelect,
		handleSelectAll,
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
		pauseMutation.mutate(Array.from(selected));
		clearSelection();
	};

	const handleResume = () => {
		resumeMutation.mutate(Array.from(selected));
		clearSelection();
	};

	const handleForceStart = (forceStart: boolean) => {
		forceStartMutation.mutate({ hashes: Array.from(selected), forceStart });
		clearSelection();
	};

	// Every removal asks for confirmation first (see DeleteTorrentsDialog).
	const requestDelete = (hashes: string[], deleteFiles: boolean) =>
		setDeleteRequest({ hashes, deleteFiles });

	const handleDelete = (deleteFiles: boolean) =>
		requestDelete(Array.from(selected), deleteFiles);

	const confirmDelete = (hashes: string[], deleteFiles: boolean) => {
		deleteMutation.mutate({ hashes, deleteFiles });
		if (hashes.some((hash) => selected.has(hash))) clearSelection();
		if (detailHash && hashes.includes(detailHash)) setDetailHash(null);
		setDeleteRequest(null);
	};

	const orderedFields = Object.keys(tableSettings).sort((a, b) => {
		const orderA = tableSettings[a as keyof ColumnsConfig]?.order ?? 0;
		const orderB = tableSettings[b as keyof ColumnsConfig]?.order ?? 0;
		return orderA - orderB;
	}) as Columns[];

	const cellRenderers: Record<Columns, (torrent: Torrent) => React.ReactNode> =
		{
			name: (torrent) => (
				<div className="text-xs truncate max-w-[300px] lg:max-w-[500px]">
					{torrent.name}
				</div>
			),
			state: (torrent) => (
				<span
					className={`text-xs ${getStateColor(torrent.state, torrent.completion_on)}`}
				>
					{getStateLabel(torrent.state, torrent.completion_on, t)}
				</span>
			),
			progress: (torrent) => {
				const pct = Math.round(torrent.progress * 100);
				const barColor =
					torrent.state.includes("error") || torrent.state === "missingFiles"
						? "bg-destructive"
						: torrent.state === "pausedDL" || torrent.state === "stoppedDL"
							? "bg-yellow-400"
							: pct === 100
								? "bg-green-500"
								: "bg-primary";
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
			dlspeed: (torrent) => (
				<div className="flex items-center gap-1">
					<Download className="h-3 w-3 text-state-downloading" />
					{formatSize(torrent.dlspeed, sizeUnit)}/s
				</div>
			),
			upspeed: (torrent) => (
				<div className="flex items-center gap-1">
					<Upload className="h-3 w-3 text-state-seeding" />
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
			<div className="text-center py-8 text-muted-foreground">
				{t("torrents.empty")}
			</div>
		);

	return (
		<div className="space-y-3">
			{/* Search bar with filter */}
			<div className="flex gap-2 items-center">
				<div className="relative flex-1">
					<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
					<input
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
			</div>

			{selected.size > 0 && (
				<div className="flex items-center gap-2 p-2 bg-muted rounded-lg overflow-x-auto">
					<span className="text-sm whitespace-nowrap">
						{tp("torrents.selected", selected.size)}
					</span>
					<Button variant="ghost" size="sm" onClick={handleResume}>
						<Play className="h-4 w-4 mr-1" /> {t("common.resume")}
					</Button>
					<Button
						variant="ghost"
						size="sm"
						onClick={() => handleForceStart(true)}
					>
						<FastForward className="h-4 w-4 mr-1" /> {t("common.forceStart")}
					</Button>
					<Button variant="ghost" size="sm" onClick={handlePause}>
						<Pause className="h-4 w-4 mr-1" /> {t("common.pause")}
					</Button>
					<Button variant="ghost" size="sm" onClick={() => handleDelete(false)}>
						<Trash2 className="h-4 w-4 mr-1" /> {t("common.delete")}
					</Button>
					<Button variant="ghost" size="sm" onClick={() => handleDelete(true)}>
						<Trash2 className="h-4 w-4 mr-1" /> {t("common.deleteWithFiles")}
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

			{/* Desktop Table */}
			<div className="hidden md:block">
				<Card>
					<CardContent className="p-0">
						<div className="overflow-x-auto">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead className="w-[40px]">
											<Checkbox
												checked={
													selected.size === sortedTorrents.length &&
													sortedTorrents.length > 0
												}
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
													className={field === "name" ? "w-[300px]" : "w-[80px]"}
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
										<TableHead className="w-[80px]" />
									</TableRow>
								</TableHeader>
								<TableBody>
									{paginatedTorrents.map((torrent) => {
										const isActive = !isStoppedState(torrent.state);
										const isForced = isForcedState(torrent.state);
										return (
											<TableRow
												key={torrent.hash}
												className={selected.has(torrent.hash) ? "bg-muted" : ""}
											>
												<TableCell>
													<Checkbox
														checked={selected.has(torrent.hash)}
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
															title={
																field === "name" ? torrent.name : undefined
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
																aria-label={t("torrents.actionsFor", { name: torrent.name })}
															>
																<MoreVertical className="h-4 w-4" />
															</Button>
														</DropdownMenuTrigger>
														<DropdownMenuContent align="end">
															<DropdownMenuItem
																onClick={() => setDetailHash(torrent.hash)}
															>
																<Eye className="h-4 w-4 mr-2" />
																{t("common.details")}
															</DropdownMenuItem>
															{torrent.magnet_uri && (
																<DropdownMenuItem
																	onClick={() => handleCopyMagnet(torrent)}
																>
																	<Magnet className="h-4 w-4 mr-2" />
																	{t("common.copyMagnet")}
																</DropdownMenuItem>
															)}
															<DropdownMenuItem
																onClick={() =>
																	isActive
																		? pauseMutation.mutate([torrent.hash])
																		: resumeMutation.mutate([torrent.hash])
																}
															>
																{isActive ? (
																	<>
																		<Pause className="h-4 w-4 mr-2" />
																		{t("common.pause")}
																	</>
																) : (
																	<>
																		<Play className="h-4 w-4 mr-2" />
																		{t("common.resume")}
																	</>
																)}
															</DropdownMenuItem>
															<DropdownMenuItem
																onClick={() =>
																	forceStartMutation.mutate({
																		hashes: [torrent.hash],
																		forceStart: !isForced,
																	})
																}
															>
																{isForced ? (
																	<>
																		<Rewind className="h-4 w-4 mr-2" />
																		{t("common.disableForceStart")}
																	</>
																) : (
																	<>
																		<FastForward className="h-4 w-4 mr-2" />
																		{t("common.forceStart")}
																	</>
																)}
															</DropdownMenuItem>
															<div className="h-px bg-border my-1" />
															<DropdownMenuItem
																onClick={() => requestDelete([torrent.hash], false)}
															>
																<Trash2 className="h-4 w-4 mr-2" />
																{t("common.delete")}
															</DropdownMenuItem>
															<DropdownMenuItem
																onClick={() => requestDelete([torrent.hash], true)}
																className="text-destructive"
															>
																<Trash2 className="h-4 w-4 mr-2" />
																{t("common.deleteWithFiles")}
															</DropdownMenuItem>
														</DropdownMenuContent>
													</DropdownMenu>
												</TableCell>
											</TableRow>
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
					const progressPct = Math.round(torrent.progress * 100);
					const barColor =
						torrent.state.includes("error") || torrent.state === "missingFiles"
							? "bg-destructive"
							: torrent.state === "pausedDL" || torrent.state === "stoppedDL"
								? "bg-yellow-400"
								: torrent.progress === 1
									? "bg-green-500"
									: "bg-primary";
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
											? pauseMutation.mutate([torrent.hash])
											: resumeMutation.mutate([torrent.hash])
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
									<span className="flex items-center gap-1">
										<Download className="h-3 w-3 text-state-downloading" />
										<span className="tabular-nums">
											{formatSize(torrent.dlspeed, sizeUnit)}/s
										</span>
									</span>
									<span className="flex items-center gap-1">
										<Upload className="h-3 w-3 text-state-seeding" />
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
											forceStartMutation.mutate({
												hashes: [torrent.hash],
												forceStart: !isForced,
											})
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
						onPause={(hash) => pauseMutation.mutate([hash])}
						onResume={(hash) => resumeMutation.mutate([hash])}
						onForceStartChange={(hash, forceStart) =>
							forceStartMutation.mutate({ hashes: [hash], forceStart })
						}
						onDelete={(hash, deleteFiles) => requestDelete([hash], deleteFiles)}
					/>
				</Suspense>
			)}

			<DeleteTorrentsDialog
				request={deleteRequest}
				torrents={torrents}
				onCancel={() => setDeleteRequest(null)}
				onConfirm={confirmDelete}
			/>
		</div>
	);
}
