import { DotMatrixValue } from "@/components/DotMatrixValue";
import { cn } from "@/lib/utils";

/** Polyline of the last samples, scaled to the highest of the pair. */
function Sparkline({
	samples,
	max,
	className,
}: {
	samples: number[];
	max: number;
	className?: string;
}) {
	const width = 56;
	const height = 18;
	if (samples.length < 2 || max <= 0) {
		// Nothing moving: a faint dotted line on the text's centre line, so it
		// does not read as an underline.
		return (
			<svg width={width} height={height} aria-hidden="true" className={className}>
				<line
					x1="1"
					x2={width - 1}
					y1={height / 2}
					y2={height / 2}
					stroke="currentColor"
					strokeOpacity="0.4"
					strokeWidth="1.5"
					strokeLinecap="round"
					strokeDasharray="0 4"
				/>
			</svg>
		);
	}
	const step = width / (samples.length - 1);
	const points = samples
		.map((value, i) => {
			const y = height - 1 - (value / max) * (height - 2);
			return `${(i * step).toFixed(1)},${y.toFixed(1)}`;
		})
		.join(" ");
	return (
		<svg
			width={width}
			height={height}
			viewBox={`0 0 ${width} ${height}`}
			aria-hidden="true"
			className={className}
		>
			<polyline
				points={`0,${height} ${points} ${width},${height}`}
				fill="currentColor"
				fillOpacity="0.12"
				stroke="none"
			/>
			<polyline
				points={points}
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinejoin="round"
				strokeLinecap="round"
			/>
		</svg>
	);
}

/**
 * Global download or upload speed of the header: dot-matrix figure plus a
 * sparkline of the last minute. The arrow and line carry the direction
 * colour; the figure stays in the text colour for contrast.
 */
export function SpeedReadout({
	direction,
	speed,
	total,
	history,
	max,
	label,
	idle,
}: {
	direction: "down" | "up";
	/** Speed is 0: the readout is dimmed, like idle speeds in the list. */
	idle: boolean;
	speed: string;
	total: string;
	history: number[];
	max: number;
	label: string;
}) {
	const tone =
		direction === "down" ? "text-state-downloading" : "text-state-seeding";
	return (
		<div
			className="flex items-center gap-2"
			title={`${label}: ${speed} (${total})`}
		>
			<Sparkline
				samples={history}
				max={max}
				className={cn("hidden lg:block", tone)}
			/>
			{/* Arrow and figure stay together; the fixed width (from sm up) keeps
			    the header from shifting as digits change, with the spare room
			    after the unit instead of between the arrow and the figure. */}
			<div
				className={cn(
					"flex items-center gap-1.5 sm:min-w-[7.5rem]",
					idle && "opacity-55",
				)}
			>
				{/* The arrow glyph sits high: drop it onto the figures' centre line. */}
				<span
					className={cn("font-bold text-sm leading-none translate-y-px", tone)}
					aria-hidden="true"
				>
					{direction === "down" ? "↓" : "↑"}
				</span>
				<span className="sr-only">{label}</span>
				<DotMatrixValue
					text={speed}
					className="text-[15px] sm:text-[17px] tabular-nums"
					unitClassName="text-[10px] sm:text-xs"
				/>
			</div>
		</div>
	);
}
