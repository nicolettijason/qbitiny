import {
	CheckSquare,
	ChevronDown,
	ChevronUp,
	Clock,
	Copy,
	Download,
	FastForward,
	File,
	Files,
	FolderOpen,
	HardDrive,
	Magnet,
	Pause,
	Play,
	Rewind,
	Server,
	Square,
	Trash2,
	TrendingUp,
	Upload,
	UserRound,
	Users,
	X,
	Zap,
} from "lucide-react";
import { useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
// Country flags of the peers list; this dialog is lazy-loaded, so the large
// flag stylesheet is only fetched when it is first opened.
import "flag-icons/css/flag-icons.min.css";

import { Button } from "@/components/ui/button";
import { useStoragePreferences } from "@/hooks/useStoragePreferences";
import { toast } from "@/hooks/use-toast";
import {
	formatDate,
	formatNextAnnounce,
	formatSize,
	formatTime,
	activateOnKey,
	getTagStyle,
	getStateColor,
	getStateLabel,
	getTrackerStatusColor,
	getTrackerStatusLabel,
	isStoppedState,
	copyToClipboard,
} from "@/helpers";
import type {
	Torrent,
	TorrentFile,
	TorrentTracker,
	TrackerEndpoint,
} from "@/types";
import {
	useSetFilePriority,
	useTorrentFiles,
	useTorrentPeers,
	useTorrentTrackers,
} from "@/hooks/useApi";
import { useTranslation } from "@/i18n";

interface TorrentDetailDialogProps {
	torrent: Torrent | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onPause: (hash: string) => void;
	onResume: (hash: string) => void;
	onForceStartChange: (hash: string, forceStart: boolean) => void;
	/** Asks for a delete: the parent shows the confirmation dialog. */
	onDelete: (hash: string, deleteFiles: boolean) => void;
}

function StatCard({
	icon,
	label,
	value,
	className,
}: {
	icon: React.ReactNode;
	label: string;
	value: React.ReactNode;
	className?: string;
}) {
	return (
		<div
			className={`bg-muted/50 rounded-lg p-3 flex flex-col gap-1 ${className ?? ""}`}
		>
			<div className="flex items-center gap-1.5 text-muted-foreground text-[10px] uppercase tracking-wider">
				{icon}
				{label}
			</div>
			<div className="text-sm font-medium truncate">{value}</div>
		</div>
	);
}

function InfoRow({
	label,
	value,
	mono,
}: {
	label: string;
	value: React.ReactNode;
	mono?: boolean;
}) {
	const { t } = useTranslation();
	const [copied, setCopied] = useState(false);
	const isString = typeof value === "string";

	const handleCopy = async () => {
		if (isString && (await copyToClipboard(value as string))) {
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		}
	};

	return (
		<div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-3 py-2 border-b border-border/40 last:border-0">
			<span className="text-[10px] uppercase tracking-wider text-muted-foreground sm:w-36 flex-shrink-0 leading-5">
				{label}
			</span>
			<span
				className={`text-xs break-all flex-1 text-left ${mono ? "font-mono text-[10px]" : ""} ${isString ? "cursor-pointer hover:text-primary transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : ""}`}
				onClick={isString ? handleCopy : undefined}
				{...(isString ? { role: "button", ...activateOnKey(handleCopy) } : {})}
				title={isString ? (copied ? t("detail.copied") : t("detail.clickToCopy")) : undefined}
				aria-live={isString ? "polite" : undefined}
			>
				{copied ? <span className="text-state-seeding">{t("detail.copied")}</span> : value}
			</span>
		</div>
	);
}

interface FileTreeNode {
	name: string;
	path: string;
	isFile: boolean;
	size: number;
	progress: number;
	priority: number;
	index: number;
	children: FileTreeNode[];
}

function buildFileTree(files: TorrentFile[]): FileTreeNode[] {
	const root: FileTreeNode[] = [];

	files.forEach((file) => {
		const parts = file.name.split("/");
		let current = root;

		parts.forEach((part, idx) => {
			const isLast = idx === parts.length - 1;
			const path = parts.slice(0, idx + 1).join("/");

			let node = current.find((n) => n.name === part);
			if (!node) {
				node = {
					name: part,
					path,
					isFile: isLast,
					size: isLast ? file.size : 0,
					progress: isLast ? file.progress : 0,
					priority: isLast ? file.priority : 0,
					index: file.index,
					children: [],
				};
				current.push(node);
			}

			if (!isLast) current = node.children;
		});
	});

	return root;
}

function FileTreeRow({
	node,
	depth,
	sizeUnit,
	onPriorityChange,
}: {
	node: FileTreeNode;
	depth: number;
	sizeUnit: string;
	onPriorityChange: (id: string, priority: number) => void;
}) {
	const indent = depth * 14;

	if (node.isFile) {
		const isSelected = node.priority > 0;
		const togglePriority = () =>
			onPriorityChange(String(node.index), isSelected ? 0 : 1);
		return (
			<div
				className="flex items-center gap-2 py-1 px-1 rounded hover:bg-muted/50 cursor-pointer text-[11px] text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
				style={{ paddingLeft: indent }}
				role="checkbox"
				aria-checked={isSelected}
				onClick={togglePriority}
				{...activateOnKey(togglePriority)}
			>
				{isSelected ? (
					<CheckSquare className="h-3.5 w-3.5 text-state-seeding flex-shrink-0" />
				) : (
					<Square className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
				)}
				<File className="h-3.5 w-3.5 flex-shrink-0" />
				<span className="truncate flex-1">{node.name}</span>
				{node.progress > 0 && node.progress < 1 && (
					<span className="flex-shrink-0">
						{Math.round(node.progress * 100)}%
					</span>
				)}
				<span className="flex-shrink-0">{formatSize(node.size, sizeUnit)}</span>
			</div>
		);
	}

	return (
		<div>
			<div
				className="flex items-center gap-2 py-1 px-1 text-[11px] font-medium"
				style={{ paddingLeft: indent }}
			>
				<FolderOpen className="h-3.5 w-3.5 text-yellow-500 flex-shrink-0" />
				<span className="truncate">{node.name}</span>
			</div>
			{node.children.map((child) => (
				<FileTreeRow
					key={child.path}
					node={child}
					depth={depth + 1}
					sizeUnit={sizeUnit}
					onPriorityChange={onPriorityChange}
				/>
			))}
		</div>
	);
}

function TrackerStatBadges({
	tier,
	status,
	seeds,
	peers,
	leech,
	down,
	next,
}: {
	tier?: number;
	status: number;
	seeds: number;
	peers: number;
	leech: number;
	down: number;
	next: string;
}) {
	const { t } = useTranslation();
	return (
		<div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[9px] text-muted-foreground/80">
			{tier !== undefined && (
				<span>
					{t("detail.tier")} <span className="text-muted-foreground">{tier}</span>
				</span>
			)}
			<span className={getTrackerStatusColor(status)}>
				{getTrackerStatusLabel(status, t)}
			</span>
			<span>
				S <span className="text-muted-foreground">{seeds >= 0 ? seeds : "—"}</span>
			</span>
			<span>
				P <span className="text-muted-foreground">{peers >= 0 ? peers : "—"}</span>
			</span>
			<span>
				L <span className="text-muted-foreground">{leech >= 0 ? leech : "—"}</span>
			</span>
			<span>
				D <span className="text-muted-foreground">{down >= 0 ? down : "—"}</span>
			</span>
			<span>
				{t("detail.next")} <span className="text-muted-foreground">{next}</span>
			</span>
		</div>
	);
}

function EndpointRow({ endpoint }: { endpoint: TrackerEndpoint }) {
	const { t } = useTranslation();
	const nextLabel = formatNextAnnounce(endpoint.next_announce, t);

	return (
		<div
			className="text-[10px] text-muted-foreground/80"
			title={endpoint.msg || endpoint.name}
		>
			{/* Desktop row */}
			<div className="hidden sm:flex items-center gap-2">
				<span className="flex-1 truncate">
					{endpoint.name}
					<span className="text-muted-foreground/50"> · v{endpoint.bt_version}</span>
				</span>
				<span className="w-9 text-center">—</span>
				<span
					className={`w-24 text-center truncate ${getTrackerStatusColor(endpoint.status)}`}
				>
					{getTrackerStatusLabel(endpoint.status, t)}
				</span>
				<span className="w-10 text-center">
					{endpoint.num_seeds >= 0 ? endpoint.num_seeds : "—"}
				</span>
				<span className="w-10 text-center">
					{endpoint.num_peers >= 0 ? endpoint.num_peers : "—"}
				</span>
				<span className="w-10 text-center">
					{endpoint.num_leeches >= 0 ? endpoint.num_leeches : "—"}
				</span>
				<span className="w-14 text-right">
					{endpoint.num_downloaded >= 0 ? endpoint.num_downloaded : "—"}
				</span>
				<span className="w-16 text-right">{nextLabel}</span>
			</div>
			{/* Mobile card */}
			<div className="flex sm:hidden flex-col gap-0.5 py-1">
				<span className="truncate">
					{endpoint.name}
					<span className="text-muted-foreground/50"> · v{endpoint.bt_version}</span>
				</span>
				<TrackerStatBadges
					status={endpoint.status}
					seeds={endpoint.num_seeds}
					peers={endpoint.num_peers}
					leech={endpoint.num_leeches}
					down={endpoint.num_downloaded}
					next={nextLabel}
				/>
			</div>
		</div>
	);
}

function TrackerRow({ tracker }: { tracker: TorrentTracker }) {
	const { t } = useTranslation();
	const [expanded, setExpanded] = useState(false);
	const hasEndpoints = tracker.endpoints && tracker.endpoints.length > 0;
	const nextLabel = formatNextAnnounce(tracker.next_announce, t);

	return (
		<div>
			<div
				className={hasEndpoints ? "cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : ""}
				title={tracker.msg || tracker.url}
				onClick={hasEndpoints ? () => setExpanded((v) => !v) : undefined}
				{...(hasEndpoints
					? {
							role: "button",
							...activateOnKey(() => setExpanded((v) => !v)),
							"aria-expanded": expanded,
						}
					: {})}
			>
				{/* Desktop row */}
				<div className="hidden sm:flex items-center gap-2 text-[10px] text-muted-foreground hover:text-foreground transition-colors">
					<span className="w-3 flex-shrink-0 flex items-center justify-center">
						{hasEndpoints ? (
							expanded ? (
								<ChevronUp className="h-2.5 w-2.5" />
							) : (
								<ChevronDown className="h-2.5 w-2.5" />
							)
						) : null}
					</span>
					<span className="flex-1 truncate">{tracker.url}</span>
					<span className="w-9 text-center">
						{tracker.tier >= 0 ? tracker.tier : "—"}
					</span>
					<span
						className={`w-24 text-center truncate ${getTrackerStatusColor(tracker.status)}`}
					>
						{getTrackerStatusLabel(tracker.status, t)}
					</span>
					<span className="w-10 text-center">
						{tracker.num_seeds >= 0 ? tracker.num_seeds : "—"}
					</span>
					<span className="w-10 text-center">
						{tracker.num_peers >= 0 ? tracker.num_peers : "—"}
					</span>
					<span className="w-10 text-center">
						{tracker.num_leeches >= 0 ? tracker.num_leeches : "—"}
					</span>
					<span className="w-14 text-right">
						{tracker.num_downloaded >= 0 ? tracker.num_downloaded : "—"}
					</span>
					<span className="w-16 text-right">{nextLabel}</span>
				</div>
				{/* Mobile card */}
				<div className="flex sm:hidden flex-col gap-0.5 py-1.5 border-b border-border/30 last:border-0 text-muted-foreground hover:text-foreground transition-colors">
					<div className="flex items-center gap-1.5">
						<span className="w-3 flex-shrink-0 flex items-center justify-center">
							{hasEndpoints ? (
								expanded ? (
									<ChevronUp className="h-2.5 w-2.5" />
								) : (
									<ChevronDown className="h-2.5 w-2.5" />
								)
							) : null}
						</span>
						<span className="flex-1 truncate text-[10px]">{tracker.url}</span>
					</div>
					<TrackerStatBadges
						tier={tracker.tier >= 0 ? tracker.tier : undefined}
						status={tracker.status}
						seeds={tracker.num_seeds}
						peers={tracker.num_peers}
						leech={tracker.num_leeches}
						down={tracker.num_downloaded}
						next={nextLabel}
					/>
				</div>
			</div>
			{expanded && hasEndpoints && (
				<div className="ml-5 mt-1 mb-1.5 space-y-1.5 sm:space-y-1 border-l border-border/40 pl-2">
					{tracker.endpoints.map((endpoint, idx) => (
						<EndpointRow key={`${endpoint.name}-${idx}`} endpoint={endpoint} />
					))}
				</div>
			)}
		</div>
	);
}

export function TorrentDetailDialog({
	torrent: liveTorrent,
	open,
	onOpenChange,
	onPause,
	onResume,
	onForceStartChange,
	onDelete,
}: TorrentDetailDialogProps) {
	const { t, tp } = useTranslation();
	// Keep showing the last torrent while the close animation plays.
	const [lastTorrent, setLastTorrent] = useState(liveTorrent);
	if (liveTorrent && liveTorrent !== lastTorrent) setLastTorrent(liveTorrent);
	const torrent = liveTorrent ?? lastTorrent;
	const [showMagnet, setShowMagnet] = useState(false);
	const [showFiles, setShowFiles] = useState(false);
	const [showPeers, setShowPeers] = useState(false);
	const [showTrackers, setShowTrackers] = useState(false);
	const { sizeUnit } = useStoragePreferences();

	const { data: filesData, isLoading: filesLoading } = useTorrentFiles(
		open ? (torrent?.hash ?? null) : null,
		showFiles,
		!!torrent && torrent.progress < 1,
	);
	const setFilePriority = useSetFilePriority();
	const { data: peersInfo, isLoading: peersLoading } = useTorrentPeers(
		torrent?.hash || "",
		open && showPeers,
	);
	const { data: trackersInfo, isLoading: trackersLoading } =
		useTorrentTrackers(torrent?.hash || "", open && showTrackers);

	if (!torrent) return null;

	const isActive = !isStoppedState(torrent.state);
	const progressPct = Math.round(torrent.progress * 100);
	const stateColor = getStateColor(torrent.state, torrent.completion_on);
	const stateLabel = getStateLabel(torrent.state, torrent.completion_on, t);

	let trackerHost = "";
	try {
		trackerHost = new URL(torrent.tracker).hostname;
	} catch (_) {
		/* ignore */
	}

	const tags = torrent.tags
		? torrent.tags
				.split(",")
				.map((t) => t.trim())
				.filter(Boolean)
		: [];

	const handleFilePriorityChange = async (id: string, priority: number) => {
		try {
			await setFilePriority.mutateAsync({ hash: torrent.hash, id, priority });
		} catch {
			toast.error(t("detail.filePriorityFailed"));
		}
	};

	const fileTree = filesData ? buildFileTree(filesData) : [];
	const selectedFilesCount =
		filesData?.filter((f) => f.priority > 0).length || 0;
	const totalFilesSize = filesData?.reduce((acc, f) => acc + f.size, 0) || 0;
	const selectedFilesSize =
		filesData
			?.filter((f) => f.priority > 0)
			.reduce((acc, f) => acc + f.size, 0) || 0;

	return (
		<DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 duration-200" />

				{/* Panel: bottom sheet on mobile, centered dialog from sm up */}
				<DialogPrimitive.Content
					aria-describedby={undefined}
					className="fixed z-50 inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 w-full sm:max-w-2xl lg:max-w-3xl max-h-[92dvh] sm:max-h-[85dvh] flex flex-col bg-card border border-border rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-4 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 sm:data-[state=closed]:zoom-out-95 duration-200"
				>
					{/* Header */}
					<div className="flex-shrink-0 px-4 pt-4 pb-3 border-b border-border/60">
						<div className="flex items-start gap-3">
							{/* Progress ring / icon */}
							<div className="relative flex-shrink-0 w-12 h-12 sm:w-14 sm:h-14">
								<svg className="w-full h-full -rotate-90" viewBox="0 0 48 48">
									<circle
										cx="24"
										cy="24"
										r="20"
										fill="none"
										stroke="currentColor"
										strokeWidth="3"
										className="text-muted/30"
									/>
									<circle
										cx="24"
										cy="24"
										r="20"
										fill="none"
										stroke="currentColor"
										strokeWidth="3"
										strokeDasharray={`${2 * Math.PI * 20}`}
										strokeDashoffset={`${2 * Math.PI * 20 * (1 - torrent.progress)}`}
										strokeLinecap="round"
										className={
											progressPct === 100 ? "text-state-seeding" : "text-primary"
										}
									/>
								</svg>
								<span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold">
									{progressPct}%
								</span>
							</div>

							<div className="flex-1 min-w-0">
								<DialogPrimitive.Title
									className="text-sm font-semibold leading-tight line-clamp-2 sm:line-clamp-1"
									title={torrent.name}
								>
									{torrent.name}
								</DialogPrimitive.Title>
								<div className="flex flex-wrap items-center gap-2 mt-1">
									<span className={`text-xs font-medium ${stateColor}`}>
										{stateLabel}
									</span>
									{torrent.category && (
										<span
											className="text-[10px] rounded-full px-2 py-0.5 font-medium"
											style={getTagStyle(torrent.category)}
										>
											{torrent.category}
										</span>
									)}
									{tags.map((tag) => (
										<span
											key={tag}
											className="text-[10px] rounded-full px-2 py-0.5 bg-muted text-muted-foreground"
										>
											{tag}
										</span>
									))}
								</div>
							</div>

							<DialogPrimitive.Close asChild>
								<Button
									variant="ghost"
									size="icon"
									className="flex-shrink-0 h-8 w-8"
									aria-label={t("common.close")}
								>
									<X className="h-4 w-4" />
								</Button>
							</DialogPrimitive.Close>
						</div>

						{/* Progress bar */}
						<div className="mt-3 h-1.5 bg-muted rounded-full overflow-hidden">
							<div
								className={`h-full rounded-full transition-all ${progressPct === 100 ? "bg-green-500" : "bg-primary"}`}
								style={{ width: `${progressPct}%` }}
							/>
						</div>
					</div>

					{/* Scrollable content */}
					<div className="flex-1 overflow-y-auto overscroll-contain">
						<div className="p-4 space-y-4">
							{/* Speed / Live stats grid */}
							<div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
								<StatCard
									icon={<Download className="h-3 w-3" />}
									label={t("detail.download")}
									value={
										<span className="text-state-downloading">
											{formatSize(torrent.dlspeed, sizeUnit)}/s
										</span>
									}
								/>
								<StatCard
									icon={<Upload className="h-3 w-3" />}
									label={t("detail.upload")}
									value={
										<span className="text-state-seeding">
											{formatSize(torrent.upspeed, sizeUnit)}/s
										</span>
									}
								/>
								<StatCard
									icon={<Users className="h-3 w-3" />}
									label={t("common.seeds")}
									value={`${torrent.num_seeds} (${torrent.num_complete})`}
								/>
								<StatCard
									icon={<Users className="h-3 w-3" />}
									label={t("detail.peers")}
									value={`${torrent.num_leechs} (${torrent.num_incomplete})`}
								/>
							</div>

							{/* Transfer stats */}
							<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
								<StatCard
									icon={<HardDrive className="h-3 w-3" />}
									label={t("common.size")}
									value={formatSize(torrent.size, sizeUnit)}
								/>
								<StatCard
									icon={<Download className="h-3 w-3" />}
									label={t("detail.downloaded")}
									value={formatSize(torrent.downloaded, sizeUnit)}
								/>
								<StatCard
									icon={<Upload className="h-3 w-3" />}
									label={t("detail.uploaded")}
									value={formatSize(torrent.uploaded, sizeUnit)}
								/>
								<StatCard
									icon={<TrendingUp className="h-3 w-3" />}
									label={t("detail.ratio")}
									value={torrent.ratio.toFixed(3)}
								/>
								<StatCard
									icon={<Clock className="h-3 w-3" />}
									label={t("detail.eta")}
									value={formatTime(torrent.eta)}
								/>
								<StatCard
									icon={<Zap className="h-3 w-3" />}
									label={t("detail.activeTime")}
									value={formatTime(torrent.time_active)}
								/>
							</div>

							{/* Details */}
							<div className="rounded-lg border border-border/60 overflow-hidden">
								<div className="px-3 py-2 bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
									{t("common.details")}
								</div>
								<div className="px-3">
									<InfoRow label="Hash" value={torrent.hash} mono />
									<InfoRow label={t("common.category")} value={torrent.category || "—"} />
									{tags.length > 0 && (
										<InfoRow label={t("detail.tags")} value={tags.join(", ")} />
									)}
									<InfoRow label={t("detail.savePath")} value={torrent.save_path} />
									<InfoRow
										label={t("detail.tracker")}
										value={trackerHost || torrent.tracker}
									/>
									<InfoRow
										label={t("detail.addedOn")}
										value={formatDate(torrent.added_on)}
									/>
									{torrent.completion_on > 0 && (
										<InfoRow
											label={t("detail.completedOn")}
											value={formatDate(torrent.completion_on)}
										/>
									)}
									<InfoRow
										label={t("detail.priority")}
										value={
											torrent.priority > 0 ? String(torrent.priority) : t("detail.na")
										}
									/>
									<InfoRow
										label={t("detail.seedsTotal")}
										value={t("detail.connectedInSwarm", {
										connected: torrent.num_seeds,
										swarm: torrent.num_complete,
									})}
									/>
									<InfoRow
										label={t("detail.peersTotal")}
										value={t("detail.connectedInSwarm", {
										connected: torrent.num_leechs,
										swarm: torrent.num_incomplete,
									})}
									/>
									<InfoRow
										label={t("detail.avgDl")}
										value={`${formatSize(torrent.dl_speed_avg, sizeUnit)}/s`}
									/>
									<InfoRow
										label={t("detail.avgUp")}
										value={`${formatSize(torrent.up_speed_avg, sizeUnit)}/s`}
									/>
									<InfoRow
										label={t("detail.downloaded")}
										value={formatSize(torrent.downloaded, sizeUnit)}
									/>
									<InfoRow
										label={t("detail.uploaded")}
										value={t("detail.uploadedSession", {
										total: formatSize(torrent.uploaded, sizeUnit),
										session: formatSize(torrent.uploaded_session, sizeUnit),
									})}
									/>
								</div>
							</div>

							<div className="rounded-lg border border-border/60 overflow-hidden">
								<button
									className="w-full px-3 py-2 bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-medium flex items-center justify-between hover:bg-muted/60 transition-colors"
									onClick={() => setShowFiles((v) => !v)}
									aria-expanded={showFiles}
								>
									<span className="flex items-center gap-1.5">
										<Files className="h-3 w-3" />
										{t("detail.files")}
									</span>
									{showFiles ? (
										<ChevronUp className="h-3 w-3" />
									) : (
										<ChevronDown className="h-3 w-3" />
									)}
								</button>
								{showFiles && (
									<>
										<div className="px-3 py-2 border-b border-b-muted/40 text-[10px] text-muted-foreground flex items-center justify-between">
											<span>{tp("detail.filesCount", filesData?.length || 0)}</span>
											<span>
												{tp("torrents.selected", selectedFilesCount)} ·{" "}
												{formatSize(selectedFilesSize, sizeUnit)} /{" "}
												{formatSize(totalFilesSize, sizeUnit)}
											</span>
										</div>
										<div className="px-2 py-2 max-h-72 overflow-y-auto">
											{filesLoading ? (
												<p className="text-[10px] text-muted-foreground px-1">
													{t("detail.loadingFiles")}
												</p>
											) : fileTree.length > 0 ? (
												<div className="space-y-0.5">
													{fileTree.map((node) => (
														<FileTreeRow
															key={node.path}
															node={node}
															depth={0}
															sizeUnit={sizeUnit}
															onPriorityChange={handleFilePriorityChange}
														/>
													))}
												</div>
											) : (
												<p className="text-[10px] text-muted-foreground px-1">
													{t("detail.noFiles")}
												</p>
											)}
										</div>
									</>
								)}
							</div>

							<div className="rounded-lg border border-border/60 overflow-hidden">
								<button
									className="w-full px-3 py-2 bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-medium flex items-center justify-between hover:bg-muted/60 transition-colors"
									onClick={() => setShowTrackers((v) => !v)}
									aria-expanded={showTrackers}
								>
									<span className="flex items-center gap-1.5">
										<Server className="h-3 w-3" />
										{t("filters.trackers")}
									</span>
									{showTrackers ? (
										<ChevronUp className="h-3 w-3" />
									) : (
										<ChevronDown className="h-3 w-3" />
									)}
								</button>
								{showTrackers && (
									<div className="overflow-x-auto">
										<div className="px-3 py-2 border-b border-b-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
											<span className="sm:hidden">
												{t("filters.trackers")}
												{trackersInfo && trackersInfo.length > 0
													? ` (${trackersInfo.length})`
													: ""}
											</span>
											{trackersInfo && trackersInfo.length > 0 && (
												<div className="hidden sm:flex items-center gap-2 min-w-[500px]">
													<span className="w-3 flex-shrink-0" />
													<span className="flex-1">URL</span>
													<span className="w-9 text-center">{t("detail.tier")}</span>
													<span className="w-24 text-center">{t("detail.status")}</span>
													<span className="w-10 text-center">{t("common.seeds")}</span>
													<span className="w-10 text-center">{t("detail.peers")}</span>
													<span className="w-10 text-center">{t("detail.leech")}</span>
													<span className="w-14 text-right">{t("detail.down")}</span>
													<span className="w-16 text-right">{t("detail.next")}</span>
												</div>
											)}
										</div>
										<div className="px-3 py-2">
											{trackersLoading ? (
												<p className="text-[10px] text-muted-foreground">
													{t("detail.loadingTrackers")}
												</p>
											) : trackersInfo && trackersInfo.length > 0 ? (
												<div className="space-y-1 sm:min-w-[500px]">
													{trackersInfo.map((tracker, idx) => (
														<TrackerRow
															key={`${tracker.url}-${idx}`}
															tracker={tracker}
														/>
													))}
												</div>
											) : (
												<p className="text-[10px] text-muted-foreground">
													{t("detail.noTrackers")}
												</p>
											)}
										</div>
									</div>
								)}
							</div>

							<div className="rounded-lg border border-border/60 overflow-hidden">
								<button
									className="w-full px-3 py-2 bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-medium flex items-center justify-between hover:bg-muted/60 transition-colors"
									onClick={() => setShowPeers((v) => !v)}
									aria-expanded={showPeers}
								>
									<span className="flex items-center gap-1.5">
										<UserRound className="h-3 w-3" />
										{t("detail.peers")}
									</span>
									{showPeers ? (
										<ChevronUp className="h-3 w-3" />
									) : (
										<ChevronDown className="h-3 w-3" />
									)}
								</button>
								{showPeers && (
									<>
										<div className="px-3 py-2 border-b border-b-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
											{peersInfo?.peers ? (
												<div className="flex items-center justify-between">
													<span className="w-1/3">IP</span>
													<span className="w-1/3">{t("detail.port")}</span>
													<span className="w-1/3">{t("detail.dlSpeed")}</span>
												</div>
											) : (
												<span>{t("detail.peers")}</span>
											)}
										</div>
										<div className="px-3 py-2">
											{peersLoading ? (
												<p className="text-[10px] text-muted-foreground">
													{t("detail.loadingPeers")}
												</p>
											) : peersInfo?.peers ? (
												<div className="space-y-1">
													{Object.entries(peersInfo.peers).map(
														([index, peer]) => (
															<div
																key={index}
																className="flex items-center justify-between text-[10px] text-muted-foreground"
															>
																<span className="truncate w-1/3">
																	<span
																		className={`fi fi-${peer.country_code?.toLowerCase()} mr-1`}
																	></span>
																	{peer.ip}
																</span>
																<span className="w-1/3">{peer.port}</span>
																<span className="w-1/3">
																	{formatSize(peer.dl_speed, sizeUnit)}/s
																</span>
															</div>
														),
													)}
												</div>
											) : (
												<p className="text-[10px] text-muted-foreground">
													{t("detail.noPeers")}
												</p>
											)}
										</div>
									</>
								)}
							</div>

							{/* Magnet link (collapsible) */}
							{torrent.magnet_uri && (
								<div className="rounded-lg border border-border/60 overflow-hidden">
									<button
										className="w-full px-3 py-2 bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-medium flex items-center justify-between hover:bg-muted/60 transition-colors"
										onClick={() => setShowMagnet((v) => !v)}
									aria-expanded={showMagnet}
									>
										<span className="flex items-center gap-1.5">
											<Magnet className="h-3 w-3" />
											{t("detail.magnetLink")}
										</span>
										{showMagnet ? (
											<ChevronUp className="h-3 w-3" />
										) : (
											<ChevronDown className="h-3 w-3" />
										)}
									</button>
									{showMagnet && (
										<div className="px-3 py-2 flex items-start gap-2">
											<p className="flex-1 text-[10px] font-mono break-all text-muted-foreground select-all">
												{torrent.magnet_uri}
											</p>
											<Button
												variant="outline"
												size="sm"
												className="h-7 text-xs flex-shrink-0"
												onClick={async () => {
													if (await copyToClipboard(torrent.magnet_uri))
														toast.success(t("common.magnetCopied"));
													else toast.error(t("common.magnetCopyFailed"));
												}}
											>
												<Copy className="h-3 w-3 mr-1" />
												{t("detail.copy")}
											</Button>
										</div>
									)}
								</div>
							)}
						</div>
					</div>

					{/* Footer actions */}
					<div className="flex-shrink-0 px-4 py-3 border-t border-border/60 bg-muted/20">
						<div className="flex items-center justify-between flex-wrap gap-x-2 gap-y-4">
							<div className="flex items-center gap-2 flex-1">
								<Button
									size="sm"
									variant={isActive ? "outline" : "default"}
									onClick={() => {
										if (isActive) {
											onPause(torrent.hash);
										} else {
											onResume(torrent.hash);
										}
									}}
									className="gap-1.5"
								>
									{isActive ? (
										<>
											<Pause className="h-3.5 w-3.5" />
											{t("common.pause")}
										</>
									) : (
										<>
											<Play className="h-3.5 w-3.5" />
											{t("common.resume")}
										</>
									)}
								</Button>
								<Button
									size="sm"
									variant={torrent.force_start ? "default" : "outline"}
									onClick={() => {
										onForceStartChange(torrent.hash, !torrent.force_start);
									}}
									className="gap-1.5"
								>
									{!torrent.force_start ? (
										<>
											<FastForward className="h-3.5 w-3.5" />
											{t("common.forceStart")}
										</>
									) : (
										<>
											<Rewind className="h-3.5 w-3.5" />
											{t("common.disableForceStart")}
										</>
									)}
								</Button>
							</div>
							<div className="flex items-center gap-2">
								<Button
									size="sm"
									variant="outline"
									onClick={() => onDelete(torrent.hash, false)}
									className="gap-1.5 text-destructive hover:text-destructive border-destructive/30 hover:border-destructive/60"
								>
									<Trash2 className="h-3.5 w-3.5" />
									{t("common.delete")}
								</Button>
								<Button
									size="sm"
									variant="destructive"
									onClick={() => onDelete(torrent.hash, true)}
									className="gap-1.5"
								>
									<Trash2 className="h-3.5 w-3.5" />
									{t("common.deleteWithFiles")}
								</Button>
							</div>
						</div>
					</div>
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	);
}
