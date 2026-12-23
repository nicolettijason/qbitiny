import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation, type TranslationKey } from "@/i18n";

const SHORTCUTS: [keys: TranslationKey[], label: TranslationKey][] = [
	[["shortcuts.keySlash"], "shortcuts.focusFilter"],
	[["shortcuts.keyArrows"], "shortcuts.move"],
	[["shortcuts.keyShift", "shortcuts.keyArrows"], "shortcuts.extend"],
	[["shortcuts.keyCtrlA"], "shortcuts.selectAll"],
	[["shortcuts.keyEscape"], "shortcuts.clearSelection"],
	[["shortcuts.keyEnter"], "shortcuts.openDetails"],
	[["shortcuts.keySpace"], "shortcuts.pauseResume"],
	[["shortcuts.keyE"], "shortcuts.edit"],
	[["shortcuts.keyDelete"], "shortcuts.delete"],
	[["shortcuts.keyShiftDelete"], "shortcuts.deleteWithFiles"],
	[["shortcuts.keyQuestion"], "shortcuts.showHelp"],
];

export function KeyboardShortcutsDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { t } = useTranslation();
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("shortcuts.title")}</DialogTitle>
					<DialogDescription>{t("shortcuts.description")}</DialogDescription>
				</DialogHeader>
				<dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
					{SHORTCUTS.map(([keys, label]) => (
						<div key={label} className="contents">
							<dt className="flex items-center gap-1 justify-self-start">
								{keys.map((key) => (
									<kbd
										key={key}
										className="rounded border bg-muted px-1.5 py-0.5 text-xs font-medium"
									>
										{t(key)}
									</kbd>
								))}
							</dt>
							<dd className="text-muted-foreground">{t(label)}</dd>
						</div>
					))}
				</dl>
			</DialogContent>
		</Dialog>
	);
}
