import { useEffect, useRef, useState } from "react";
import { FileUp } from "lucide-react";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { isTorrentFile, isTypingTarget, parseTorrentLinks } from "@/helpers";
import { useTranslation } from "@/i18n";
import { AddTorrentForm } from "./AddTorrentForm";

interface Pending {
	links: string;
	files: File[];
	/** Remounts the form for each new paste/drop. */
	id: number;
}

const hasFiles = (e: DragEvent) =>
	!!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");

const isDialogOpen = () => !!document.querySelector("[role=dialog]");

/**
 * Adds torrents from anywhere in the app: paste a magnet / link (outside a
 * text field) or drop .torrent files on the window, and the add dialog opens
 * pre-filled. Disabled on the Add tab, which has its own fields, and while
 * a dialog is open; a file dropped outside a drop zone is still never
 * opened by the browser (which would leave the app).
 */
export function GlobalAddTorrent({ enabled }: { enabled: boolean }) {
	const { t } = useTranslation();
	const [pending, setPending] = useState<Pending | null>(null);
	const [dragging, setDragging] = useState(false);
	// dragenter/dragleave fire for every child element: count them.
	const dragDepth = useRef(0);

	useEffect(() => {
		const open = (links: string, files: File[]) =>
			setPending((prev) => ({ links, files, id: (prev?.id ?? 0) + 1 }));

		const onPaste = (e: ClipboardEvent) => {
			if (!enabled || isTypingTarget(e.target) || isDialogOpen()) return;
			const files = Array.from(e.clipboardData?.files ?? []).filter(isTorrentFile);
			const { links } = parseTorrentLinks(e.clipboardData?.getData("text") ?? "");
			if (links.length === 0 && files.length === 0) return;
			e.preventDefault();
			open(links.join("\n"), files);
		};
		const onDragEnter = (e: DragEvent) => {
			if (!enabled || !hasFiles(e) || isDialogOpen()) return;
			dragDepth.current += 1;
			setDragging(true);
		};
		const onDragLeave = (e: DragEvent) => {
			if (!enabled || !hasFiles(e)) return;
			dragDepth.current = Math.max(0, dragDepth.current - 1);
			if (dragDepth.current === 0) setDragging(false);
		};
		const onDragOver = (e: DragEvent) => {
			if (hasFiles(e)) e.preventDefault();
		};
		const onDrop = (e: DragEvent) => {
			if (!hasFiles(e)) return;
			e.preventDefault();
			dragDepth.current = 0;
			setDragging(false);
			if (!enabled || isDialogOpen()) return;
			const files = Array.from(e.dataTransfer?.files ?? []).filter(isTorrentFile);
			if (files.length > 0) open("", files);
		};

		window.addEventListener("paste", onPaste);
		window.addEventListener("dragenter", onDragEnter);
		window.addEventListener("dragleave", onDragLeave);
		window.addEventListener("dragover", onDragOver);
		window.addEventListener("drop", onDrop);
		return () => {
			window.removeEventListener("paste", onPaste);
			window.removeEventListener("dragenter", onDragEnter);
			window.removeEventListener("dragleave", onDragLeave);
			window.removeEventListener("dragover", onDragOver);
			window.removeEventListener("drop", onDrop);
			dragDepth.current = 0;
			setDragging(false);
		};
	}, [enabled]);

	return (
		<>
			{dragging && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-6 pointer-events-none">
					<div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-primary px-10 py-12 text-center">
						<FileUp className="h-10 w-10 text-primary" />
						<p className="text-lg font-medium">{t("add.dropAnywhere")}</p>
					</div>
				</div>
			)}
			<Dialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
				<DialogContent className="sm:max-w-xl max-h-[92dvh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle>{t("add.title")}</DialogTitle>
						<DialogDescription>{t("add.dialogHint")}</DialogDescription>
					</DialogHeader>
					{pending && (
						<AddTorrentForm
							key={pending.id}
							initialLinks={pending.links}
							initialFiles={pending.files}
							onAdded={() => setPending(null)}
						/>
					)}
				</DialogContent>
			</Dialog>
		</>
	);
}
