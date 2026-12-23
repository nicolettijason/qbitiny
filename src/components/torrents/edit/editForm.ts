import { parseTags } from "@/helpers";
import type { TranslationKey } from "@/i18n";
import type { Torrent } from "@/types";

import {
	common,
	isTrackerChangesEmpty,
	readDlLimit,
	readUpLimit,
	type EditChanges,
	type TrackerChanges,
} from "./editPlan";
import { isBulkTrackerChangesEmpty, isValidTrackerUrl } from "./trackers";

/** Tracker changes for several torrents, as typed. */
export interface BulkTrackerForm {
	find: string;
	replace: string;
	/** URLs to add, one per line. */
	add: string;
	remove: string;
}

/**
 * Raw values of the edit form, as typed. A missing key = untouched field.
 * Numbers stay strings until the form is checked, so that a value being
 * typed (or a wrong one) is never lost.
 */
export interface EditForm {
	name?: string;
	category?: string;
	savePath?: string;
	/** KiB/s, "" = no limit. */
	dlLimit?: string;
	upLimit?: string;
	/** "-2" = global limit, "-1" = no limit, otherwise the value. */
	ratioLimit?: string;
	/** Minutes, same special values. */
	seedingTimeLimit?: string;
	inactiveSeedingTimeLimit?: string;
	autoTMM?: boolean;
	sequential?: boolean;
	firstLastPiece?: boolean;
	superSeeding?: boolean;
	tags?: Record<string, boolean>;
	/** One torrent. */
	trackers?: TrackerChanges;
	/** Several torrents. */
	bulkTrackers?: BulkTrackerForm;
}

export type TextField =
	| "name"
	| "category"
	| "savePath"
	| "dlLimit"
	| "upLimit"
	| "ratioLimit"
	| "seedingTimeLimit"
	| "inactiveSeedingTimeLimit";

export type BooleanField =
	| "autoTMM"
	| "sequential"
	| "firstLastPiece"
	| "superSeeding";

const limitToKiB = (bytes: number) =>
	bytes > 0 ? String(Math.round((bytes / 1024) * 100) / 100) : "";

/** Current value of each text field, as the form shows it. */
export const TEXT_READERS: Record<TextField, (torrent: Torrent) => string> = {
	name: (torrent) => torrent.name,
	category: (torrent) => torrent.category,
	savePath: (torrent) => torrent.save_path,
	dlLimit: (torrent) => limitToKiB(readDlLimit(torrent)),
	upLimit: (torrent) => limitToKiB(readUpLimit(torrent)),
	ratioLimit: (torrent) => String(torrent.ratio_limit),
	seedingTimeLimit: (torrent) => String(torrent.seeding_time_limit),
	inactiveSeedingTimeLimit: (torrent) =>
		String(torrent.inactive_seeding_time_limit ?? -2),
};

export const BOOLEAN_READERS: Record<BooleanField, (torrent: Torrent) => boolean> =
	{
		autoTMM: (torrent) => torrent.auto_tmm,
		sequential: (torrent) => !!torrent.seq_dl,
		firstLastPiece: (torrent) => !!torrent.f_l_piece_prio,
		superSeeding: (torrent) => !!torrent.super_seeding,
	};

/** Per tag: every torrent has it (true), none (false), or only some. */
export function tagStates(targets: Torrent[]): Map<string, boolean | "mixed"> {
	const counts = new Map<string, number>();
	for (const torrent of targets)
		for (const tag of parseTags(torrent.tags))
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
	const states = new Map<string, boolean | "mixed">();
	for (const [tag, count] of counts)
		states.set(tag, count === targets.length ? true : "mixed");
	return states;
}

export const commonText = (targets: Torrent[], field: TextField) =>
	common(targets, TEXT_READERS[field]);

export const commonBoolean = (targets: Torrent[], field: BooleanField) =>
	common(targets, BOOLEAN_READERS[field]);

export type FormErrors = Partial<Record<keyof EditForm, TranslationKey>>;

function parseNumber(raw: string, integer: boolean): number | null {
	const text = raw.trim().replace(",", ".");
	if (!/^\d+(\.\d+)?$/.test(text)) return null;
	const value = Number(text);
	if (!Number.isFinite(value) || (integer && !Number.isInteger(value)))
		return null;
	return value;
}

/** A share limit: -2 / -1 kept as such, otherwise a value >= 0. */
function parseShareLimit(raw: string, integer: boolean): number | null {
	const text = raw.trim();
	if (text === "-2" || text === "-1") return Number(text);
	return parseNumber(text, integer);
}

/** The changes to apply, or the errors to show. */
export function toChanges(form: EditForm): {
	changes: EditChanges;
	errors: FormErrors;
} {
	const changes: EditChanges = {};
	const errors: FormErrors = {};

	if (form.name !== undefined) {
		const name = form.name.trim();
		if (name) changes.name = name;
		else errors.name = "edit.errorRequired";
	}
	if (form.category !== undefined) changes.category = form.category.trim();
	if (form.savePath !== undefined) {
		const path = form.savePath.trim();
		if (path) changes.savePath = path;
		else errors.savePath = "edit.errorRequired";
	}

	for (const field of ["dlLimit", "upLimit"] as const) {
		const raw = form[field];
		if (raw === undefined) continue;
		if (raw.trim() === "") {
			changes[field] = 0;
			continue;
		}
		const value = parseNumber(raw, false);
		if (value === null) errors[field] = "edit.errorNumber";
		else changes[field] = Math.round(value * 1024);
	}

	const shareFields = [
		["ratioLimit", false],
		["seedingTimeLimit", true],
		["inactiveSeedingTimeLimit", true],
	] as const;
	for (const [field, integer] of shareFields) {
		const raw = form[field];
		if (raw === undefined) continue;
		const value = parseShareLimit(raw, integer);
		if (value === null)
			errors[field] = integer ? "edit.errorMinutes" : "edit.errorNumber";
		else changes[field] = value;
	}

	for (const field of [
		"autoTMM",
		"sequential",
		"firstLastPiece",
		"superSeeding",
	] as const)
		if (form[field] !== undefined) changes[field] = form[field];

	if (form.tags && Object.keys(form.tags).length > 0) changes.tags = form.tags;

	if (form.trackers && !isTrackerChangesEmpty(form.trackers)) {
		const urls = [
			...form.trackers.edited.map((edit) => edit.to),
			...form.trackers.added,
		];
		if (urls.some((url) => !isValidTrackerUrl(url)))
			errors.trackers = "edit.errorTrackerUrl";
		else changes.trackers = form.trackers;
	}

	if (form.bulkTrackers) {
		const find = form.bulkTrackers.find.trim();
		const replace = form.bulkTrackers.replace.trim();
		const remove = form.bulkTrackers.remove.trim();
		const add = [...new Set(form.bulkTrackers.add.split(/\s+/).filter(Boolean))];
		if (replace && !find) errors.bulkTrackers = "edit.errorFindRequired";
		else if (add.some((url) => !isValidTrackerUrl(url)))
			errors.bulkTrackers = "edit.errorTrackerUrl";
		else {
			const bulk = { find, replace, add, remove };
			if (!isBulkTrackerChangesEmpty(bulk)) changes.bulkTrackers = bulk;
		}
	}

	return { changes, errors };
}
