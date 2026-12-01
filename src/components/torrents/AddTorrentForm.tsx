import { useRef, useState } from "react";
import { FileUp, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	useAddTorrents,
	useCategories,
	useServerPreferences,
} from "@/hooks/useApi";
import { toast } from "@/hooks/use-toast";
import { isTorrentFile, parseTorrentLinks } from "@/helpers";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

interface AddTorrentFormProps {
	initialLinks?: string;
	initialFiles?: File[];
	/** Called once the torrents were sent to qBittorrent. */
	onAdded?: () => void;
	/** Puts the focus in the links field on mount. */
	autoFocus?: boolean;
}

/**
 * Links (one per line) and/or .torrent files, sent in a single request,
 * with the category, save path and start options. Used by the Add tab and
 * by the dialog opened when pasting a link or dropping files anywhere.
 */
export function AddTorrentForm({
	initialLinks = "",
	initialFiles = [],
	onAdded,
	autoFocus,
}: AddTorrentFormProps) {
	const { t, tp } = useTranslation();
	const [linksText, setLinksText] = useState(initialLinks);
	const [files, setFiles] = useState<File[]>(initialFiles);
	const [category, setCategory] = useState("");
	const [savePath, setSavePath] = useState("");
	// undefined = not touched: qBittorrent's own default applies.
	const [start, setStart] = useState<boolean>();
	const [autoTMM, setAutoTMM] = useState<boolean>();
	const [dragOver, setDragOver] = useState(false);
	const fileInputRef = useRef<HTMLInputElement>(null);

	const addTorrents = useAddTorrents();
	const { data: categories } = useCategories();
	const { data: prefs } = useServerPreferences();

	const { links, invalid } = parseTorrentLinks(linksText);
	const count = links.length + files.length;
	const defaultStart = !(
		prefs?.add_stopped_enabled ??
		prefs?.start_paused_enabled ??
		false
	);
	const autoTMMChecked = autoTMM ?? prefs?.auto_tmm_enabled ?? false;
	const categoryPath = categories?.[category]?.savePath;
	const categoryNames = Object.keys(categories ?? {}).sort((a, b) =>
		a.localeCompare(b),
	);
	const savePaths = Array.from(
		new Set(
			[prefs?.save_path, ...Object.values(categories ?? {}).map((c) => c.savePath)]
				.filter((path): path is string => !!path),
		),
	);

	const addFiles = (list: FileList | File[]) => {
		const all = Array.from(list);
		const torrents = all.filter(isTorrentFile);
		if (torrents.length < all.length) toast.error(t("add.onlyTorrentFiles"));
		setFiles((prev) => [
			...prev,
			...torrents.filter(
				(file) => !prev.some((p) => p.name === file.name && p.size === file.size),
			),
		]);
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (count === 0 || invalid.length > 0) return;
		try {
			await addTorrents.mutateAsync({
				urls: links,
				files,
				category: category.trim() || undefined,
				savePath: autoTMMChecked ? undefined : savePath.trim() || undefined,
				stopped: start === undefined ? undefined : !start,
				autoTMM,
			});
			toast.success(tp("add.added", count));
			setLinksText("");
			setFiles([]);
			onAdded?.();
		} catch {
			toast.error(t("common.addTorrentFailed"));
		}
	};

	return (
		<form onSubmit={handleSubmit} className="space-y-5">
			<div className="space-y-2">
				<Label htmlFor="add-links">{t("add.linksLabel")}</Label>
				<textarea
					id="add-links"
					rows={3}
					autoFocus={autoFocus}
					value={linksText}
					onChange={(e) => setLinksText(e.target.value)}
					placeholder={t("add.urlPlaceholder")}
					aria-invalid={invalid.length > 0}
					aria-describedby="add-links-hint"
					className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm font-mono shadow-xs placeholder:text-muted-foreground placeholder:font-sans focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring aria-invalid:border-destructive resize-y min-h-20 break-all"
				/>
				<p
					id="add-links-hint"
					className={cn(
						"text-xs",
						invalid.length > 0 ? "text-destructive" : "text-muted-foreground",
					)}
				>
					{invalid.length > 0
						? t("add.invalidLinks", { lines: invalid.slice(0, 3).join(", ") })
						: t("add.linksHint")}
				</p>
			</div>

			<div className="space-y-2">
				<span className="text-sm font-medium">{t("add.filesLabel")}</span>
				<button
					type="button"
					className={cn(
						"w-full border-2 border-dashed rounded-lg p-5 flex flex-col items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
						dragOver
							? "border-primary bg-primary/5"
							: "border-border hover:border-primary/50 hover:bg-muted/30",
					)}
					onDragOver={(e) => {
						e.preventDefault();
						setDragOver(true);
					}}
					onDragLeave={() => setDragOver(false)}
					onDrop={(e) => {
						e.preventDefault();
						e.stopPropagation();
						setDragOver(false);
						addFiles(e.dataTransfer.files);
					}}
					onClick={() => fileInputRef.current?.click()}
				>
					<FileUp
						className={cn(
							"h-8 w-8",
							dragOver ? "text-primary" : "text-muted-foreground",
						)}
					/>
					<span className="text-sm font-medium">{t("add.dropHere")}</span>
					<span className="text-xs text-muted-foreground">{t("add.orBrowse")}</span>
				</button>
				<input
					ref={fileInputRef}
					type="file"
					accept=".torrent,application/x-bittorrent"
					multiple
					className="hidden"
					onChange={(e) => {
						if (e.target.files) addFiles(e.target.files);
						e.target.value = "";
					}}
				/>
				{files.length > 0 && (
					<ul className="space-y-1">
						{files.map((file) => (
							<li
								key={file.name + file.size}
								className="flex items-center gap-2 rounded-md bg-muted/50 pl-3 text-sm"
							>
								<span className="truncate flex-1" title={file.name}>
									{file.name}
								</span>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="h-8 w-8 shrink-0"
									onClick={() => setFiles((prev) => prev.filter((f) => f !== file))}
									aria-label={t("add.removeFile", { name: file.name })}
								>
									<X className="h-4 w-4" />
								</Button>
							</li>
						))}
					</ul>
				)}
			</div>

			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-2">
					<Label htmlFor="add-category">{t("common.category")}</Label>
					<Input
						id="add-category"
						list="add-categories"
						autoComplete="off"
						placeholder={t("add.categoryPlaceholder")}
						value={category}
						onChange={(e) => setCategory(e.target.value)}
					/>
					<datalist id="add-categories">
						{categoryNames.map((name) => (
							<option key={name} value={name} />
						))}
					</datalist>
				</div>
				<div className="space-y-2">
					<Label htmlFor="add-save-path">{t("add.savePath")}</Label>
					<Input
						id="add-save-path"
						list="add-save-paths"
						autoComplete="off"
						disabled={autoTMMChecked}
						placeholder={
							categoryPath ||
							(prefs?.save_path
								? t("add.defaultPath", { path: prefs.save_path })
								: t("add.savePathPlaceholder"))
						}
						value={savePath}
						onChange={(e) => setSavePath(e.target.value)}
						aria-describedby={autoTMMChecked ? "add-save-path-hint" : undefined}
					/>
					<datalist id="add-save-paths">
						{savePaths.map((path) => (
							<option key={path} value={path} />
						))}
					</datalist>
					{autoTMMChecked && (
						<p id="add-save-path-hint" className="text-xs text-muted-foreground">
							{t("add.autoTMMPathHint")}
						</p>
					)}
				</div>
			</div>

			<div className="space-y-3">
				<div className="flex items-center gap-2">
					<Checkbox
						id="add-start"
						checked={start ?? defaultStart}
						onCheckedChange={(checked) => setStart(!!checked)}
					/>
					<Label htmlFor="add-start" className="font-normal">
						{t("add.startNow")}
					</Label>
				</div>
				<div className="flex items-center gap-2">
					<Checkbox
						id="add-auto-tmm"
						checked={autoTMMChecked}
						onCheckedChange={(checked) => setAutoTMM(!!checked)}
					/>
					<Label htmlFor="add-auto-tmm" className="font-normal">
						{t("add.autoTMM")}
					</Label>
				</div>
			</div>

			<Button
				type="submit"
				className="w-full"
				disabled={addTorrents.isPending || count === 0 || invalid.length > 0}
			>
				{addTorrents.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
				{count > 0 ? tp("add.submit", count) : t("add.title")}
			</Button>
		</form>
	);
}
