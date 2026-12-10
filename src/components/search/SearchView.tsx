import { useState, useMemo, useRef, useEffect } from "react";
import {
	Search as SearchIcon,
	Loader2,
	ExternalLink,
	ArrowUpDown,
	ArrowUp,
	ArrowDown,
	ChevronLeft,
	ChevronRight,
	ChevronDown,
	ChevronUp,
	Download,
	X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { useStoragePreferences } from "@/hooks/useStoragePreferences";
import { qbitClient } from "@/lib/api";
import { useAddTorrents, useSearchPlugins } from "@/hooks/useApi";
import type { SearchResult } from "@/types";
import { formatSize } from "@/helpers";
import { useTranslation } from "@/i18n";

type SortField =
	| "fileName"
	| "fileSize"
	| "nbSeeders"
	| "nbLeechers"
	| "siteUrl";
type SortDirection = "asc" | "desc";

const PAGE_SIZE = 20;

const resultKey = (result: SearchResult) =>
	`${result.siteUrl}|${result.fileUrl}|${result.fileName}`;
const POLL_INTERVAL_MS = 1000;
// Safety net in case the server never reports the end of the search.
const MAX_SEARCH_DURATION_MS = 10 * 60 * 1000;

export function SearchView() {
	const { t, tp } = useTranslation();
	const [query, setQuery] = useState("");
	const [results, setResults] = useState<SearchResult[]>([]);
	const [isSearching, setIsSearching] = useState(false);
	const [searched, setSearched] = useState(false);
	const { data: pluginsData, isError: pluginsError } = useSearchPlugins();
	const enabledPlugins =
		pluginsData?.plugins.filter((plugin) => plugin.enabled) ?? [];
	const [sortField, setSortField] = useState<SortField>("nbSeeders");
	const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
	const [currentPage, setCurrentPage] = useState(1);
	const [selectedResult, setSelectedResult] = useState<SearchResult | null>(
		null,
	);
	const addTorrents = useAddTorrents();
	const isDownloading = addTorrents.isPending;
	// Keyed by result, not by position: results keep arriving and moving.
	const [expandedResult, setExpandedResult] = useState<string | null>(null);
	const cancelSearchRef = useRef(false);
	const currentSearchIdRef = useRef<number | null>(null);
	const { sizeUnit } = useStoragePreferences();

	// Leaving the view stops the polling loop, which then deletes the search
	// on the server (see handleSearch).
	useEffect(
		() => () => {
			cancelSearchRef.current = true;
		},
		[],
	);

	const handleSearch = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!query.trim()) return;
		// qBittorrent refuses a search (409) when no plugin is enabled.
		if (pluginsData && enabledPlugins.length === 0) {
			toast.error(t("search.noPlugins"));
			return;
		}
		cancelSearchRef.current = false;
		setIsSearching(true);
		setSearched(true);
		setResults([]);
		setCurrentPage(1);
		setExpandedResult(null);

		let id: number | null = null;
		try {
			({ id } = await qbitClient.startSearch(query));
			currentSearchIdRef.current = id;

			if (!id) {
				toast.error(t("search.noPlugins"));
				return;
			}
			// Poll until the plugins are done (status leaves "Running"), the
			// user cancels, or the view is left. Each poll only asks for the
			// results not received yet.
			let collected: SearchResult[] = [];
			const startedAt = Date.now();
			while (
				!cancelSearchRef.current &&
				Date.now() - startedAt < MAX_SEARCH_DURATION_MS
			) {
				await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
				if (cancelSearchRef.current) break;

				const { results: batch, status } = await qbitClient.getSearchResults(
					id,
					collected.length,
				);

				if (batch && batch.length > 0) {
					collected = [...collected, ...batch];
					setResults(collected);
				}

				if (status !== "Running") break;
			}
		} catch (err) {
			console.error("Search error:", err);
			toast.error(
				t("search.unavailable"),
			);
		} finally {
			// The results are kept here: free them (and stop the search if it
			// timed out or was cancelled) on the server.
			if (id) qbitClient.deleteSearch(id).catch(() => {});
			setIsSearching(false);
			currentSearchIdRef.current = null;
			cancelSearchRef.current = false;
		}
	};

	const handleCancelSearch = async () => {
		// The ref stops the polling loop immediately.
		cancelSearchRef.current = true;

		const id = currentSearchIdRef.current;
		if (id != null) {
			try {
				await qbitClient.stopSearch(id);
				toast.info(t("search.cancelled"));
			} catch (err) {
				console.warn("Failed to stop search on server", err);
				toast.error(t("search.cancelFailed"));
			}
		} else {
			toast.info(t("search.cancelled"));
		}
	};

	const sortedResults = useMemo(() => {
		return [...results].sort((a, b) => {
			let aVal: string | number = a[sortField];
			let bVal: string | number = b[sortField];

			if (typeof aVal === "string") {
				aVal = aVal.toLowerCase();
				bVal = (bVal as string).toLowerCase();
			}

			if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
			if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
			return 0;
		});
	}, [results, sortField, sortDirection]);

	const totalPages = Math.ceil(sortedResults.length / PAGE_SIZE);
	const paginatedResults = sortedResults.slice(
		(currentPage - 1) * PAGE_SIZE,
		currentPage * PAGE_SIZE,
	);

	const handleSort = (field: SortField) => {
		if (sortField === field) {
			setSortDirection(sortDirection === "asc" ? "desc" : "asc");
		} else {
			setSortField(field);
			setSortDirection("desc");
		}
	};

	// Through the shared mutation, so the torrent list refreshes at once.
	const handleDownload = async () => {
		if (!selectedResult?.fileUrl) return;

		try {
			await addTorrents.mutateAsync({ urls: [selectedResult.fileUrl] });
			toast.success(t("search.added"));
			setSelectedResult(null);
		} catch (err) {
			console.error("Download error:", err);
			toast.error(t("common.addTorrentFailed"));
		}
	};


	const SortIcon = ({ field }: { field: SortField }) => {
		if (sortField !== field)
			return <ArrowUpDown className="h-4 w-4 ml-1 inline opacity-50" />;
		return sortDirection === "asc" ? (
			<ArrowUp className="h-4 w-4 ml-1 inline" />
		) : (
			<ArrowDown className="h-4 w-4 ml-1 inline" />
		);
	};

	const sortLabels: Record<SortField, string> = {
		fileName: t("common.name"),
		fileSize: t("common.size"),
		nbSeeders: t("common.seeds"),
		nbLeechers: t("common.leeches"),
		siteUrl: t("search.source"),
	};

	return (
		<div className="space-y-4">
			<Card className="gap-2">
				<CardHeader className="flex justify-between">
					<CardTitle>{t("search.title")}</CardTitle>
					{/* <CardDescription className='text-xs'>Results {results.length}</CardDescription> */}
				</CardHeader>
				<CardContent className="py-2">
					<form onSubmit={handleSearch} className="flex gap-2">
						<Input
							type="search"
							aria-label={t("search.placeholder")}
							placeholder={t("search.placeholder")}
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							required
						/>
						<Button type="submit" disabled={isSearching} aria-label={t("search.title")}>
							{isSearching ? (
								<Loader2 className="h-4 w-4 animate-spin" />
							) : (
								<SearchIcon className="h-4 w-4" />
							)}
						</Button>
						{isSearching && (
							<Button
								type="button"
								variant="ghost"
								size="icon"
								onClick={handleCancelSearch}
								aria-label={t("search.cancel")}
								className="ml-2"
							>
								<X className="h-4 w-4" />
							</Button>
						)}
					</form>
				</CardContent>
			</Card>

			{/* Before the first search: which plugins will answer. */}
			{!searched && pluginsData && (
				<div className="rounded-xl border border-dashed py-10 px-4 text-center space-y-2">
					{enabledPlugins.length > 0 ? (
						<>
							<p className="font-medium">
								{tp("search.pluginsReady", enabledPlugins.length)}
							</p>
							<p className="text-sm text-muted-foreground">
								{enabledPlugins.map((plugin) => plugin.name).join(", ")}
							</p>
						</>
					) : (
						<>
							<p className="font-medium">{t("search.noPluginsTitle")}</p>
							<p className="text-sm text-muted-foreground max-w-md mx-auto">
								{t("search.noPluginsHint")}
							</p>
						</>
					)}
				</div>
			)}
			{!searched && pluginsError && (
				<p className="text-center text-sm text-muted-foreground py-6">
					{t("search.unavailable")}
				</p>
			)}

			{searched && !isSearching && results.length === 0 && (
				<div className="rounded-xl border border-dashed py-10 px-4 text-center space-y-2">
					<p className="font-medium">{t("search.noResults")}</p>
					<p className="text-sm text-muted-foreground">
						{t("search.noResultsHint")}
					</p>
				</div>
			)}

			{results.length > 0 && (
				<>
					{/* Mobile Sort Dropdown */}
					<div className="md:hidden flex items-center justify-between">
						<span className="text-sm text-muted-foreground">
							{tp("search.results", sortedResults.length)}
						</span>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button variant="outline" size="sm">
									<ArrowUpDown className="h-4 w-4 mr-2" />
									{t("common.sortBy", { field: sortLabels[sortField] })}
									{sortDirection === "asc" ? " ↑" : " ↓"}
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem onClick={() => handleSort("fileName")}>
									{t("common.name")}{" "}
									{sortField === "fileName" &&
										(sortDirection === "asc" ? "↑" : "↓")}
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => handleSort("fileSize")}>
									{t("common.size")}{" "}
									{sortField === "fileSize" &&
										(sortDirection === "asc" ? "↑" : "↓")}
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => handleSort("nbSeeders")}>
									{t("common.seeds")}{" "}
									{sortField === "nbSeeders" &&
										(sortDirection === "asc" ? "↑" : "↓")}
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => handleSort("nbLeechers")}>
									{t("common.leeches")}{" "}
									{sortField === "nbLeechers" &&
										(sortDirection === "asc" ? "↑" : "↓")}
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => handleSort("siteUrl")}>
									{t("search.source")}{" "}
									{sortField === "siteUrl" &&
										(sortDirection === "asc" ? "↑" : "↓")}
								</DropdownMenuItem>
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
												<TableHead className="flex-1">
													<button
														onClick={() => handleSort("fileName")}
														className="flex items-center hover:text-foreground"
													>
														{t("common.name")} <SortIcon field="fileName" />
													</button>
												</TableHead>
												<TableHead>
													<button
														onClick={() => handleSort("fileSize")}
														className="flex items-center hover:text-foreground"
													>
														{t("common.size")} <SortIcon field="fileSize" />
													</button>
												</TableHead>
												<TableHead>
													<button
														onClick={() => handleSort("nbSeeders")}
														className="flex items-center hover:text-foreground"
													>
														{t("common.seeds")} <SortIcon field="nbSeeders" />
													</button>
												</TableHead>
												<TableHead>
													<button
														onClick={() => handleSort("nbLeechers")}
														className="flex items-center hover:text-foreground"
													>
														{t("common.leeches")} <SortIcon field="nbLeechers" />
													</button>
												</TableHead>
												<TableHead>
													<button
														onClick={() => handleSort("siteUrl")}
														className="flex items-center hover:text-foreground"
													>
														{t("search.source")} <SortIcon field="siteUrl" />
													</button>
												</TableHead>
												<TableHead className="w-[100px]"></TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{paginatedResults.map((result, index) => (
												<TableRow
													key={index}
													className="cursor-pointer hover:bg-muted/50"
													onClick={() =>
														result.fileUrl && setSelectedResult(result)
													}
												>
													<TableCell className="font-medium truncate max-w-[300px]">
														{result.fileName}
													</TableCell>
													<TableCell>
														{formatSize(result.fileSize, sizeUnit)}
													</TableCell>
													<TableCell className="text-state-seeding">
														{result.nbSeeders}
													</TableCell>
													<TableCell className="text-destructive">
														{result.nbLeechers}
													</TableCell>
													<TableCell className="text-muted-foreground truncate max-w-[150px]">
														{result.siteUrl}
													</TableCell>
													<TableCell>
														<div className="flex items-center gap-1">
															{result.fileUrl && (
																<Button
																	variant="ghost"
																	size="icon"
																	onClick={(e) => {
																		e.stopPropagation();
																		setSelectedResult(result);
																	}}
																	aria-label={t("common.download")}
																>
																	<Download className="h-4 w-4" />
																</Button>
															)}
															{result.descrLink && (
																<a
																	href={result.descrLink}
																	target="_blank"
																	rel="noopener noreferrer"
																	onClick={(e) => e.stopPropagation()}
																	className="flex items-center justify-center w-8 h-8 rounded hover:bg-accent"
																>
																	<ExternalLink className="h-4 w-4" />
																</a>
															)}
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

					{/* Mobile Cards */}
					<div className="md:hidden space-y-2">
						{paginatedResults.map((result, index) => {
							const key = resultKey(result);
							const isExpanded = expandedResult === key;
							return (
								<Card key={index} className="py-3">
									<CardContent className="px-3">
										<div className="flex items-start gap-2">
											<div
												className="flex-1 min-w-0 cursor-pointer"
												onClick={() =>
													result.fileUrl && setSelectedResult(result)
												}
											>
												<div className="flex items-center justify-between text-[10px]">
													<span className="text-muted-foreground">
														{t("search.seedsLeeches", {
														seeds: result.nbSeeders,
														leeches: result.nbLeechers,
													})}
													</span>
												</div>
												<p className="font-medium text-xs break-words max-w-[240px]">
													{result.fileName}
												</p>
												<div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
													<span className="flex-shrink-0">
														{formatSize(result.fileSize, sizeUnit)}
													</span>
													<span className="truncate">{result.siteUrl}</span>
												</div>

												{isExpanded && (
													<div className="mt-1 pt-1 border-t space-y-1 text-[10px]">
														<div className="flex justify-between">
															<span className="text-muted-foreground">
																{t("search.labelSize")}
															</span>
															<span>
																{formatSize(result.fileSize, sizeUnit)}
															</span>
														</div>
														<div className="flex justify-between">
															<span className="text-muted-foreground">
																{t("search.labelSeeds")}
															</span>
															<span>{result.nbSeeders}</span>
														</div>
														<div className="flex justify-between">
															<span className="text-muted-foreground">
																{t("search.labelLeeches")}
															</span>
															<span>{result.nbLeechers}</span>
														</div>
														<div className="flex justify-between">
															<span className="text-muted-foreground">
																{t("search.labelSource")}
															</span>
															<span className="truncate">{result.siteUrl}</span>
														</div>
													</div>
												)}
											</div>
											<Button
												variant="ghost"
												size="icon"
												className="h-6 w-6 flex-shrink-0"
												onClick={(e) => {
													e.stopPropagation();
													setExpandedResult(isExpanded ? null : key);
												}}
												aria-expanded={isExpanded}
												aria-label={isExpanded ? t("common.collapse") : t("common.expand")}
											>
												{isExpanded ? (
													<ChevronUp className="h-3 w-3" />
												) : (
													<ChevronDown className="h-3 w-3" />
												)}
											</Button>
										</div>

										<div className="flex items-center gap-1 mt-1">
											{result.fileUrl && (
												<Button
													variant="ghost"
													size="icon"
													className="h-7 w-7"
													onClick={(e) => {
														e.stopPropagation();
														setSelectedResult(result);
													}}
													aria-label={t("common.download")}
												>
													<Download className="h-3 w-3" />
												</Button>
											)}
											{result.descrLink && (
												<a
													href={result.descrLink}
													target="_blank"
													rel="noopener noreferrer"
													onClick={(e) => e.stopPropagation()}
													className="flex items-center justify-center w-8 h-8 rounded hover:bg-accent"
													aria-label={t("search.openDetails")}
												>
													<ExternalLink className="h-3 w-3" />
												</a>
											)}
										</div>
									</CardContent>
								</Card>
							);
						})}
					</div>

					{/* Pagination: below the table on desktop, the cards on mobile */}
					{totalPages > 1 && (
						<div className="flex items-center justify-between gap-2 px-2">
							<div className="text-sm text-muted-foreground">
								{t("search.showing", {
									from: (currentPage - 1) * PAGE_SIZE + 1,
									to: Math.min(currentPage * PAGE_SIZE, sortedResults.length),
									total: sortedResults.length,
								})}
							</div>
							<div className="flex items-center gap-2">
								<Button
									variant="outline"
									size="sm"
									onClick={() => setCurrentPage((p) => p - 1)}
									disabled={currentPage === 1}
								>
									<ChevronLeft className="h-4 w-4" />
								</Button>
								<span className="text-sm">
									{t("common.pageOf", { page: currentPage, total: totalPages })}
								</span>
								<Button
									variant="outline"
									size="sm"
									onClick={() => setCurrentPage((p) => p + 1)}
									disabled={currentPage === totalPages}
								>
									<ChevronRight className="h-4 w-4" />
								</Button>
							</div>
						</div>
					)}
				</>
			)}

			{/* Download Dialog */}
			<Dialog
				open={!!selectedResult}
				onOpenChange={() => setSelectedResult(null)}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t("search.downloadTitle")}</DialogTitle>
						<DialogDescription>
							{t("search.downloadConfirm")}
						</DialogDescription>
					</DialogHeader>
					{selectedResult && (
						<div className="py-4">
							<p className="font-medium">{selectedResult.fileName}</p>
							<div className="text-sm text-muted-foreground mt-2 space-y-1">
								<p>
									{t("search.labelSize")}{" "}
									{formatSize(selectedResult.fileSize, sizeUnit)}
								</p>
								<p>
									{t("search.labelSeeds")} {selectedResult.nbSeeders} |{" "}
									{t("search.labelLeeches")} {selectedResult.nbLeechers}
								</p>
								<p>
									{t("search.labelSource")} {selectedResult.siteUrl}
								</p>
							</div>
						</div>
					)}
					<DialogFooter>
						<Button variant="outline" onClick={() => setSelectedResult(null)}>
							{t("common.cancel")}
						</Button>
						<Button onClick={handleDownload} disabled={isDownloading}>
							{isDownloading ? (
								<Loader2 className="h-4 w-4 animate-spin mr-2" />
							) : (
								<Download className="h-4 w-4 mr-2" />
							)}
							{t("common.download")}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
