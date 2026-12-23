import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	refreshTorrentsTrackers,
	useCategories,
	useTags,
	useTorrentsTrackers,
} from "@/hooks/useApi";
import { useStoragePreferences } from "@/hooks/useStoragePreferences";
import { toast } from "@/hooks/use-toast";
import { useTranslation, type TranslationKey } from "@/i18n";
import type { Torrent } from "@/types";

import {
	BooleanChoice,
	EditField,
	ShareLimitInput,
	TagChips,
} from "./EditFields";
import { EditResults, EditReview } from "./EditReview";
import {
	commonBoolean,
	commonText,
	tagStates,
	toChanges,
	type BooleanField,
	type BulkTrackerForm,
	type EditForm,
	type TextField,
} from "./editForm";
import {
	buildEditPlan,
	runEditPlan,
	type EditOperation,
	type OperationResult,
	type TrackerChanges,
} from "./editPlan";
import { TrackerEditor } from "./TrackerEditor";
import { BulkTrackerFields } from "./BulkTrackerFields";

type Step = "form" | "review" | "running" | "results";

const FIELD_LABELS: Record<keyof EditForm, TranslationKey> = {
	name: "common.name",
	category: "common.category",
	tags: "edit.tags",
	autoTMM: "edit.autoManagement",
	savePath: "edit.savePath",
	dlLimit: "edit.dlLimit",
	upLimit: "edit.upLimit",
	ratioLimit: "edit.ratioLimit",
	seedingTimeLimit: "edit.seedingTimeLimit",
	inactiveSeedingTimeLimit: "edit.inactiveSeedingTimeLimit",
	sequential: "edit.sequential",
	firstLastPiece: "edit.firstLastPiece",
	superSeeding: "edit.superSeeding",
	trackers: "edit.trackers",
	bulkTrackers: "edit.trackers",
};

const EMPTY_BULK_TRACKERS: BulkTrackerForm = {
	find: "",
	replace: "",
	add: "",
	remove: "",
};

/**
 * Edits one torrent or several at once. Only the fields the user changed
 * are sent, and for each one only the torrents that do not have the value
 * yet. With several torrents (or when files will move), the changes are
 * reviewed before being applied.
 */
export function EditTorrentsDialog({
	hashes,
	torrents,
	onClose,
}: {
	/** null = closed. */
	hashes: string[] | null;
	torrents: Torrent[] | undefined;
	onClose: () => void;
}) {
	return (
		<Dialog open={!!hashes} onOpenChange={(open) => !open && onClose()}>
			{hashes && (
				<EditTorrentsContent
					// A new form for each opening.
					key={hashes.join(",")}
					hashes={hashes}
					torrents={torrents}
					onClose={onClose}
				/>
			)}
		</Dialog>
	);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
			<h3 className="text-sm font-semibold">{title}</h3>
			{children}
		</section>
	);
}

function EditTorrentsContent({
	hashes,
	torrents,
	onClose,
}: {
	hashes: string[];
	torrents: Torrent[] | undefined;
	onClose: () => void;
}) {
	const { t, tp } = useTranslation();
	const { sizeUnit } = useStoragePreferences();
	const queryClient = useQueryClient();
	const { data: categoryMap } = useCategories();
	const { data: tagList } = useTags();

	const [form, setForm] = useState<EditForm>({});
	const [step, setStep] = useState<Step>("form");
	const [results, setResults] = useState<OperationResult[]>([]);
	// The plan being sent: shown as it was while the list syncs meanwhile.
	const [runningPlan, setRunningPlan] = useState<EditOperation[]>([]);
	const [trackersValid, setTrackersValid] = useState(true);
	const [trackerEditorKey, setTrackerEditorKey] = useState(0);
	const [newTag, setNewTag] = useState("");
	const [addedTags, setAddedTags] = useState<string[]>([]);

	// Live values: torrents removed meanwhile drop out of the edit.
	const targets = (torrents ?? []).filter((torrent) =>
		hashes.includes(torrent.hash),
	);
	const single = targets.length === 1 ? targets[0] : null;
	const anyIncomplete = targets.some((torrent) => torrent.progress < 1);
	const anyComplete = targets.some((torrent) => torrent.progress >= 1);
	// The save path can only be chosen while automatic management is off,
	// otherwise the category decides it.
	const managedAfter = (torrent: Torrent) => form.autoTMM ?? torrent.auto_tmm;
	const savePathLocked = targets.some(managedAfter);

	const { changes, errors } = toChanges(form);
	if (savePathLocked) delete changes.savePath;
	// Only the section on screen counts: if the selection drops to one
	// torrent, the bulk tracker fields are hidden and must not be sent.
	if (single) delete changes.bulkTrackers;
	else delete changes.trackers;
	// Several torrents: their trackers are read once a tracker change is
	// typed, and the plan waits for all of them.
	const bulkActive = !single && !!changes.bulkTrackers;
	const trackerLists = useTorrentsTrackers(
		single ? [] : targets.map((torrent) => torrent.hash),
		bulkActive,
	);
	const trackersReady = trackerLists.loaded === targets.length;
	const bulkPending = bulkActive && !trackersReady;
	const plan = buildEditPlan(
		targets,
		changes,
		trackersReady ? trackerLists.byHash : undefined,
	);
	const hasErrors =
		Object.keys(errors).length > 0 || !trackersValid || bulkPending;
	const needsReview =
		targets.length > 1 || plan.some((operation) => operation.warnings.length > 0);

	// Field helpers: a value equal to the current one is not a change.
	const setText = (field: TextField, raw: string) =>
		setForm((previous) => {
			const current = commonText(targets, field);
			const next = { ...previous };
			// Emptied while the torrents differ: back to "unchanged", so that a
			// value typed then erased never clears every torrent.
			const untouched = current.mixed
				? raw.trim() === ""
				: current.value === raw;
			if (untouched) delete next[field];
			else next[field] = raw;
			return next;
		});
	const setBoolean = (field: BooleanField, value: boolean) =>
		setForm((previous) => {
			const current = commonBoolean(targets, field);
			const next = { ...previous };
			if (!current.mixed && current.value === value) delete next[field];
			else next[field] = value;
			// Turning automatic management on takes the save path back.
			if (field === "autoTMM" && value) delete next.savePath;
			return next;
		});
	const reset = (field: keyof EditForm) =>
		setForm((previous) => {
			const next = { ...previous };
			delete next[field];
			// Automatic management back on for some torrents: the save path
			// is locked again.
			if (field === "autoTMM" && targets.some((torrent) => torrent.auto_tmm))
				delete next.savePath;
			return next;
		});

	const textProps = (field: TextField) => {
		const current = commonText(targets, field);
		const errorKey = errors[field];
		const error = errorKey ? t(errorKey) : undefined;
		return {
			field: {
				id: `edit-${field}`,
				label: t(FIELD_LABELS[field]),
				mixed: current.mixed,
				modified: field in form,
				onReset: () => reset(field),
				error,
			},
			value: form[field] ?? (current.mixed ? undefined : current.value),
			mixed: current.mixed,
			invalid: !!error,
		};
	};

	const renderText = (
		field: TextField,
		options: {
			hint?: string;
			disabled?: boolean;
			list?: string;
			unit?: string;
			placeholder?: string;
		} = {},
	) => {
		const { field: fieldProps, value, mixed, invalid } = textProps(field);
		const id = fieldProps.id;
		const hasNote =
			!!fieldProps.error || (mixed && !(field in form)) || !!options.hint;
		return (
			<EditField {...fieldProps} hint={options.hint} mixedInControl>
				<div className="flex items-center gap-2">
					<Input
						id={id}
						value={value ?? ""}
						placeholder={mixed ? t("edit.mixed") : options.placeholder}
						disabled={options.disabled}
						list={options.list}
						autoComplete="off"
						inputMode={options.unit ? "decimal" : undefined}
						onChange={(event) => setText(field, event.target.value)}
						aria-invalid={invalid}
						aria-describedby={hasNote ? `${id}-note` : undefined}
						className={options.unit ? "w-32" : undefined}
					/>
					{options.unit && (
						<span className="text-sm text-muted-foreground">{options.unit}</span>
					)}
				</div>
			</EditField>
		);
	};

	const renderBoolean = (field: BooleanField, hint?: string) => {
		const current = commonBoolean(targets, field);
		const id = `edit-${field}`;
		const modified = field in form;
		const value = form[field] ?? (current.mixed ? undefined : current.value);
		return (
			<EditField
				id={id}
				label={t(FIELD_LABELS[field])}
				mixed={current.mixed}
				modified={modified}
				onReset={() => reset(field)}
				hint={hint}
			>
				<BooleanChoice
					id={id}
					value={value}
					onChange={(next) => setBoolean(field, next)}
					describedBy={(current.mixed && !modified) || hint ? `${id}-note` : undefined}
				/>
			</EditField>
		);
	};

	const renderShareLimit = (
		field: "ratioLimit" | "seedingTimeLimit" | "inactiveSeedingTimeLimit",
	) => {
		const { field: fieldProps, value, mixed, invalid } = textProps(field);
		const minutes = field !== "ratioLimit";
		return (
			<EditField {...fieldProps} mixedInControl>
				<ShareLimitInput
					id={fieldProps.id}
					value={value}
					onChange={(next) => setText(field, next)}
					defaultCustom={minutes ? "1440" : "2"}
					unit={minutes ? t("edit.minutesUnit") : undefined}
					describedBy={
						fieldProps.error || (mixed && !fieldProps.modified)
							? `${fieldProps.id}-note`
							: undefined
					}
					invalid={invalid}
				/>
			</EditField>
		);
	};

	// Tags: those of the torrents, every known one, and the ones added here.
	const initialTags = tagStates(targets);
	const tagNames = [
		...new Set([...(tagList ?? []), ...initialTags.keys(), ...addedTags]),
	].sort((a, b) => a.localeCompare(b));
	const toggleTag = (tag: string) =>
		setForm((previous) => {
			const original = initialTags.get(tag) ?? false;
			const current = previous.tags?.[tag] ?? original;
			let next: boolean | undefined;
			if (current === "mixed") next = true;
			else if (current === true) next = false;
			else next = original === "mixed" ? undefined : true;
			if (next === original) next = undefined;
			const tags = { ...previous.tags };
			if (next === undefined) delete tags[tag];
			else tags[tag] = next;
			const result: EditForm = { ...previous, tags };
			if (Object.keys(tags).length === 0) delete result.tags;
			return result;
		});
	const newTagError = newTag.includes(",") ? t("edit.tagCommaError") : undefined;
	const addNewTag = () => {
		const tag = newTag.trim();
		if (!tag || newTagError) return;
		setAddedTags((previous) => (previous.includes(tag) ? previous : [...previous, tag]));
		setForm((previous) => {
			if (initialTags.get(tag) === true) return previous;
			return { ...previous, tags: { ...previous.tags, [tag]: true } };
		});
		setNewTag("");
	};

	const onTrackersChange = (next: TrackerChanges | undefined, valid: boolean) => {
		setTrackersValid(valid);
		setForm((previous) => {
			const result = { ...previous };
			if (next) result.trackers = next;
			else delete result.trackers;
			return result;
		});
	};

	const setBulkTrackers = (value: BulkTrackerForm) =>
		setForm((previous) => {
			const next = { ...previous };
			if (Object.values(value).some((text) => text.trim() !== ""))
				next.bulkTrackers = value;
			else delete next.bulkTrackers;
			return next;
		});

	// Under the tracker fields: loading, then what the changes will do.
	const bulkOperation = plan.find((operation) => operation.kind === "bulkTrackers");
	let bulkStatus = t("edit.bulkHint");
	if (bulkActive && trackerLists.failed > 0)
		bulkStatus = tp("edit.trackersLoadFailed", trackerLists.failed);
	else if (bulkPending)
		bulkStatus = t("edit.trackersLoadingCount", {
			loaded: trackerLists.loaded,
			total: targets.length,
		});
	else if (bulkActive && !bulkOperation) bulkStatus = t("edit.bulkNoMatch");
	else if (bulkOperation?.kind === "bulkTrackers") {
		const count = (key: "edited" | "added" | "removed") =>
			bulkOperation.value.reduce((sum, item) => sum + item[key].length, 0);
		bulkStatus = t("edit.bulkPreview", {
			torrents: tp("torrents.count", bulkOperation.targets.length),
			changes: [
				count("edited") > 0 && tp("edit.trackersEdited", count("edited")),
				count("added") > 0 && tp("edit.trackersAdded", count("added")),
				count("removed") > 0 && tp("edit.trackersRemoved", count("removed")),
			]
				.filter(Boolean)
				.join(", "),
		});
	}

	const apply = async () => {
		setStep("running");
		setRunningPlan(plan);
		// Built again from fresh values: sequential download and first/last
		// pieces can only be flipped, so a stale value would flip them back.
		await queryClient.refetchQueries({ queryKey: ["torrents"] });
		const fresh = (queryClient.getQueryData<Torrent[]>(["torrents"]) ?? []).filter(
			(torrent) => hashes.includes(torrent.hash),
		);
		let trackersByHash: Awaited<ReturnType<typeof refreshTorrentsTrackers>> | undefined;
		if (changes.bulkTrackers) {
			try {
				trackersByHash = await refreshTorrentsTrackers(
					queryClient,
					fresh.map((torrent) => torrent.hash),
				);
			} catch {
				// Nothing was sent yet: back to the review, to try again.
				toast.error(t("edit.trackersReloadFailed"));
				setStep("review");
				return;
			}
		}
		const latest = buildEditPlan(fresh, changes, trackersByHash);
		setRunningPlan(latest);
		const outcome = await runEditPlan(latest);
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["torrents"] }),
			queryClient.invalidateQueries({ queryKey: ["categories"] }),
			queryClient.invalidateQueries({ queryKey: ["tags"] }),
			queryClient.invalidateQueries({ queryKey: ["torrent"] }),
		]);
		if (outcome.every((result) => !result.error)) {
			const changed = new Set(
				latest.flatMap((operation) => operation.targets.map((torrent) => torrent.hash)),
			);
			toast.success(tp("edit.applied", changed.size));
			onClose();
			return;
		}
		setResults(outcome);
		setStep("results");
	};

	const unchangedLabels = (
		[
			...(single ? (["name"] as const) : []),
			"category",
			"tags",
			"autoTMM",
			"savePath",
			"dlLimit",
			"upLimit",
			"ratioLimit",
			"seedingTimeLimit",
			"inactiveSeedingTimeLimit",
			...(anyIncomplete ? (["sequential", "firstLastPiece"] as const) : []),
			...(anyComplete ? (["superSeeding"] as const) : []),
			...(single ? (["trackers"] as const) : (["bulkTrackers"] as const)),
		] satisfies (keyof EditForm)[]
	)
		.filter((field) => !(field in form))
		.map((field) => t(FIELD_LABELS[field]));

	const savePaths = [
		...new Set((torrents ?? []).map((torrent) => torrent.save_path).filter(Boolean)),
	].sort();
	const speedUnit = `K${sizeUnit}/s`;

	if (targets.length === 0)
		return (
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("edit.dialogTitleGone")}</DialogTitle>
					<DialogDescription>{t("edit.torrentsGone")}</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button onClick={onClose}>{t("common.close")}</Button>
				</DialogFooter>
			</DialogContent>
		);

	const title =
		step === "review" || step === "running"
			? t("edit.reviewTitle")
			: step === "results"
				? t("edit.resultsTitle")
				: single
					? t("edit.dialogTitleOne")
					: tp("edit.dialogTitle", targets.length);
	const description =
		step === "form"
			? single
				? single.name
				: t("edit.dialogDescription")
			: step === "results"
				? t("edit.resultsDescription")
				: tp("edit.reviewDescription", targets.length);

	return (
		<DialogContent
			className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-2xl"
			// The requests keep going once sent: no closing until they are done.
			showCloseButton={step !== "running"}
			onEscapeKeyDown={(event) => step === "running" && event.preventDefault()}
			onInteractOutside={(event) => step === "running" && event.preventDefault()}
		>
			<DialogHeader>
				<DialogTitle>{title}</DialogTitle>
				<DialogDescription className="[overflow-wrap:anywhere]">
					{description}
				</DialogDescription>
			</DialogHeader>

			<div className="-mx-6 overflow-y-auto px-6 py-1">
				{/* Hidden rather than unmounted during the review, so Back finds
				    the tracker editor's rows as they were left. */}
				{step !== "results" && (
					<form
						id="edit-torrents-form"
						hidden={step !== "form"}
						className="grid grid-cols-[minmax(0,1fr)] gap-8"
						onSubmit={(event) => {
							event.preventDefault();
							if (plan.length === 0 || hasErrors) return;
							if (needsReview) setStep("review");
							else void apply();
						}}
					>
						<Section title={t("edit.sectionGeneral")}>
							{single && renderText("name", { hint: t("edit.nameHint") })}
							{renderText("category", {
								list: "edit-category-list",
								placeholder: t("filters.noCategory"),
							})}
							<datalist id="edit-category-list">
								{Object.keys(categoryMap ?? {}).map((name) => (
									<option key={name} value={name} />
								))}
							</datalist>
							<EditField
								id="edit-tags"
								label={t("edit.tags")}
								mixed={false}
								modified={"tags" in form}
								onReset={() => reset("tags")}
								hint={targets.length > 1 ? t("edit.tagsHint") : undefined}
							>
								<TagChips
									id="edit-tags"
									tags={tagNames.map((tag) => {
										const original = initialTags.get(tag) ?? false;
										const wanted = form.tags?.[tag];
										return {
											tag,
											state: wanted ?? original,
											modified: wanted !== undefined,
										};
									})}
									onToggle={toggleTag}
								/>
								<div className="flex flex-wrap items-center gap-2">
									<Input
										value={newTag}
										onChange={(event) => setNewTag(event.target.value)}
										onKeyDown={(event) => {
											if (event.key !== "Enter") return;
											event.preventDefault();
											addNewTag();
										}}
										placeholder={t("edit.newTagPlaceholder")}
										aria-label={t("edit.newTagTitle")}
										aria-invalid={!!newTagError}
										className="w-full sm:w-56"
									/>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={addNewTag}
										disabled={!newTag.trim() || !!newTagError}
									>
										<Plus className="h-4 w-4" />
										{t("edit.addTag")}
									</Button>
								</div>
								{newTagError && (
									<p className="text-xs text-destructive">{newTagError}</p>
								)}
							</EditField>
							{renderBoolean("autoTMM")}
							{renderText("savePath", {
								list: "edit-save-path-list",
								disabled: savePathLocked,
								hint: savePathLocked ? t("edit.savePathLocked") : t("edit.savePathHint"),
							})}
							<datalist id="edit-save-path-list">
								{savePaths.map((path) => (
									<option key={path} value={path} />
								))}
							</datalist>
						</Section>

						<Section title={t("edit.sectionSpeed")}>
							<div className="grid gap-4 sm:grid-cols-2">
								{renderText("dlLimit", {
									unit: speedUnit,
									placeholder: t("edit.limitNone"),
									hint: t("edit.limitHint"),
								})}
								{renderText("upLimit", {
									unit: speedUnit,
									placeholder: t("edit.limitNone"),
									hint: t("edit.limitHint"),
								})}
							</div>
						</Section>

						<Section title={t("edit.sectionSharing")}>
							{renderShareLimit("ratioLimit")}
							{renderShareLimit("seedingTimeLimit")}
							{renderShareLimit("inactiveSeedingTimeLimit")}
						</Section>

						{(anyIncomplete || anyComplete) && (
							<Section title={t("edit.sectionDownload")}>
								{anyIncomplete && renderBoolean("sequential")}
								{anyIncomplete && renderBoolean("firstLastPiece")}
								{anyComplete && renderBoolean("superSeeding", t("edit.superSeedingHint"))}
							</Section>
						)}

						{single && (
							<Section title={t("edit.trackers")}>
								<EditField
									id="edit-trackers"
									label={t("edit.announceUrls")}
									mixed={false}
									modified={"trackers" in form}
									onReset={() => {
										reset("trackers");
										setTrackersValid(true);
										setTrackerEditorKey((key) => key + 1);
									}}
								>
									<TrackerEditor
										key={trackerEditorKey}
										id="edit-trackers"
										hash={single.hash}
										onChange={onTrackersChange}
									/>
								</EditField>
							</Section>
						)}

						{!single && (
							<Section title={t("edit.trackers")}>
								<EditField
									id="edit-bulkTrackers"
									label={t("edit.announceUrls")}
									mixed={false}
									modified={"bulkTrackers" in form}
									onReset={() => reset("bulkTrackers")}
									error={errors.bulkTrackers && t(errors.bulkTrackers)}
									hint={bulkStatus}
								>
									<BulkTrackerFields
										id="edit-bulkTrackers"
										value={form.bulkTrackers ?? EMPTY_BULK_TRACKERS}
										onChange={setBulkTrackers}
										describedBy="edit-bulkTrackers-note"
									/>
								</EditField>
							</Section>
						)}
					</form>
				)}

				{(step === "review" || step === "running") && (
					<EditReview
						plan={step === "running" ? runningPlan : plan}
						unchangedLabels={unchangedLabels}
						showTorrents={targets.length > 1}
					/>
				)}

				{step === "results" && <EditResults results={results} />}
			</div>

			<DialogFooter className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				{step === "form" ? (
					<p className="text-sm text-muted-foreground" aria-live="polite">
						{plan.length === 0
							? t("edit.noChanges")
							: t("edit.summary", {
									changes: tp("edit.changes", plan.length),
									torrents: tp("torrents.count", targets.length),
								})}
					</p>
				) : (
					<span />
				)}
				<div className="flex flex-col-reverse gap-2 sm:flex-row">
					{step === "form" && (
						<>
							<Button type="button" variant="outline" onClick={onClose}>
								{t("common.cancel")}
							</Button>
							<Button
								type="submit"
								form="edit-torrents-form"
								disabled={plan.length === 0 || hasErrors}
							>
								{needsReview ? t("edit.review") : t("edit.apply")}
							</Button>
						</>
					)}
					{(step === "review" || step === "running") && (
						<>
							<Button
								type="button"
								variant="outline"
								onClick={() => setStep("form")}
								disabled={step === "running"}
							>
								{t("edit.back")}
							</Button>
							<Button
								type="button"
								onClick={() => void apply()}
								disabled={step === "running" || plan.length === 0}
								autoFocus
							>
								{step === "running" && <Loader2 className="h-4 w-4 animate-spin" />}
								{tp(
									"edit.applyCount",
									(step === "running" ? runningPlan : plan).length,
								)}
							</Button>
						</>
					)}
					{step === "results" && (
						<Button type="button" onClick={onClose}>
							{t("common.close")}
						</Button>
					)}
				</div>
			</DialogFooter>
		</DialogContent>
	);
}
