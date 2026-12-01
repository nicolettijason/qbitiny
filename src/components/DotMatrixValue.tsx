import { cn } from "@/lib/utils";

/**
 * A figure in the Doto dot-matrix face (the LED look of qbitiny's live
 * readouts) with its unit in the regular face: "2.24" + "MB/s".
 * `text` is split on its last space ("2.24 MB/s"), as formatSize writes it.
 */
export function DotMatrixValue({
	text,
	className,
	unitClassName,
}: {
	text: string;
	className?: string;
	unitClassName?: string;
}) {
	const split = text.lastIndexOf(" ");
	const value = split < 0 ? text : text.slice(0, split);
	const unit = split < 0 ? "" : text.slice(split + 1);
	return (
		<span className="inline-flex items-baseline gap-1 whitespace-nowrap">
			<span
				className={cn(
					// Heaviest weight: big dots stay legible at header size.
					"font-dot font-black leading-none",
					className,
				)}
			>
				{value}
			</span>
			{unit && (
				<span className={cn("text-xs text-muted-foreground", unitClassName)}>
					{unit}
				</span>
			)}
		</span>
	);
}
