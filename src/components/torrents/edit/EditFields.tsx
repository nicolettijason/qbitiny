import type { ReactNode } from "react";
import { Check, Minus, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

/**
 * One field of the edit dialog. `mixed`: the torrents have different
 * values. A modified field gets a mark on its left and a button that puts
 * it back as it was. Ids: `id` for the control, `${id}-label` for the
 * label, `${id}-note` for the mixed/hint/error text. `mixedInControl`:
 * the control already shows "Multiple values" (placeholder), the note is
 * then only read by screen readers.
 */
export function EditField({
	id,
	label,
	mixed,
	modified,
	onReset,
	hint,
	error,
	mixedInControl = false,
	children,
}: {
	id: string;
	label: string;
	mixed: boolean;
	modified: boolean;
	onReset: () => void;
	hint?: string;
	error?: string;
	mixedInControl?: boolean;
	children: ReactNode;
}) {
	const { t } = useTranslation();
	const mixedNote = mixed && !modified && !error;
	const note = error ?? (mixedNote ? t("edit.mixed") : hint);
	return (
		<div
			className={cn(
				"grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 border-l-2 pl-3",
				modified ? "border-primary" : "border-transparent",
			)}
		>
			<div className="flex min-h-7 items-center gap-2">
				<Label id={`${id}-label`} htmlFor={id}>
					{label}
				</Label>
				{modified && (
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="ml-auto h-7 w-7 text-muted-foreground"
						onClick={onReset}
						title={t("edit.undoField", { field: label })}
						aria-label={t("edit.undoField", { field: label })}
					>
						<RotateCcw className="h-3.5 w-3.5" />
					</Button>
				)}
			</div>
			{children}
			{note && (
				<p
					id={`${id}-note`}
					className={cn(
						"text-xs",
						error ? "text-destructive" : "text-muted-foreground",
						mixedNote && mixedInControl && "sr-only",
					)}
				>
					{note}
				</p>
			)}
		</div>
	);
}

/** On / off. Neither is selected while the torrents differ. */
export function BooleanChoice({
	id,
	value,
	onChange,
	describedBy,
}: {
	id: string;
	value: boolean | undefined;
	onChange: (value: boolean) => void;
	describedBy?: string;
}) {
	const { t } = useTranslation();
	return (
		<div
			id={id}
			role="group"
			aria-labelledby={`${id}-label`}
			aria-describedby={describedBy}
			className="inline-flex w-fit gap-0.5 rounded-md border p-0.5"
		>
			{[true, false].map((option) => (
				<Button
					key={String(option)}
					type="button"
					size="sm"
					variant={value === option ? "default" : "ghost"}
					aria-pressed={value === option}
					className="h-7 px-3"
					onClick={() => onChange(option)}
				>
					{option ? t("edit.on") : t("edit.off")}
				</Button>
			))}
		</div>
	);
}

type LimitMode = "global" | "unlimited" | "custom";

/**
 * A share limit: qBittorrent's global limit, none, or a value. `value` is
 * the raw form value ("-2", "-1" or a number), undefined while mixed.
 */
export function ShareLimitInput({
	id,
	value,
	onChange,
	defaultCustom,
	unit,
	describedBy,
	invalid,
}: {
	id: string;
	value: string | undefined;
	onChange: (value: string) => void;
	defaultCustom: string;
	unit?: string;
	describedBy?: string;
	invalid: boolean;
}) {
	const { t } = useTranslation();
	const mode: LimitMode | undefined =
		value === undefined
			? undefined
			: value === "-2"
				? "global"
				: value === "-1"
					? "unlimited"
					: "custom";
	return (
		<div className="flex flex-wrap items-center gap-2">
			<Select
				value={mode}
				onValueChange={(next: LimitMode) =>
					onChange(
						next === "global" ? "-2" : next === "unlimited" ? "-1" : defaultCustom,
					)
				}
			>
				<SelectTrigger
					id={id}
					className="w-44"
					aria-describedby={describedBy}
				>
					<SelectValue placeholder={t("edit.mixed")} />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="global">{t("edit.limitGlobal")}</SelectItem>
					<SelectItem value="unlimited">{t("edit.limitNone")}</SelectItem>
					<SelectItem value="custom">{t("edit.limitCustom")}</SelectItem>
				</SelectContent>
			</Select>
			{mode === "custom" && (
				<div className="flex items-center gap-2">
					<Input
						inputMode="decimal"
						className="w-28"
						value={value}
						onChange={(event) => onChange(event.target.value)}
						aria-labelledby={`${id}-label`}
						aria-describedby={describedBy}
						aria-invalid={invalid}
					/>
					{unit && <span className="text-sm text-muted-foreground">{unit}</span>}
				</div>
			)}
		</div>
	);
}

/**
 * Tags as chips with three states: on every torrent (✓), on some (–), on
 * none. A click goes to the next state the user can ask for; coming back to
 * the initial state means "unchanged".
 */
export function TagChips({
	id,
	tags,
	onToggle,
}: {
	id: string;
	tags: { tag: string; state: boolean | "mixed"; modified: boolean }[];
	onToggle: (tag: string) => void;
}) {
	return (
		<div
			id={id}
			role="group"
			aria-labelledby={`${id}-label`}
			className="flex flex-wrap gap-1.5"
		>
			{tags.map(({ tag, state, modified }) => (
				<button
					key={tag}
					type="button"
					role="checkbox"
					aria-checked={state === "mixed" ? "mixed" : state}
					onClick={() => onToggle(tag)}
					className={cn(
						"inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors",
						"focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
						state === true
							? "border-primary bg-primary text-primary-foreground"
							: state === "mixed"
								? "border-primary/60 bg-primary/10"
								: "text-muted-foreground hover:bg-accent",
						modified && "ring-2 ring-primary/30",
					)}
				>
					{state === true && <Check className="h-3 w-3" />}
					{state === "mixed" && <Minus className="h-3 w-3" />}
					{tag}
				</button>
			))}
		</div>
	);
}
