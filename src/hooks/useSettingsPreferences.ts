import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Preferences } from "@/types";
import { defaultPreferences } from "@/constants";
import { getStoredTableSettings } from "@/helpers";
import { qbitClient } from "@/lib/api";
import { useStoragePreferences } from "./useStoragePreferences";
import { useTranslation } from "@/i18n";
import type { TranslationKey } from "@/i18n";

/** Server-side sections saved separately, and the fields each one sends. */
export const SETTINGS_SECTIONS = {
	general: [
		"locale",
		"save_path",
		"temp_path",
		"temp_path_enabled",
		"create_subfolder_enabled",
		"start_paused_enabled",
		"auto_tmm_enabled",
	],
	queueing: [
		"queueing_enabled",
		"max_active_downloads",
		"max_active_torrents",
		"max_active_uploads",
	],
	speed: ["dl_limit", "up_limit", "alt_dl_limit", "alt_up_limit"],
	connection: [
		"listen_port",
		"upnp",
		"random_port",
		"dht",
		"pex",
		"lsd",
		"encryption",
	],
	authentication: [
		"web_ui_username",
		"bypass_local_auth",
		"bypass_auth_subnet_whitelist_enabled",
		"bypass_auth_subnet_whitelist",
	],
} satisfies Record<string, (keyof Preferences)[]>;

export type SettingsSection = keyof typeof SETTINGS_SECTIONS;

/** Speed limits: KiB/s in the UI, bytes/s in the API (-1/0 kept as is). */
const SPEED_FIELDS = new Set<keyof Preferences>(SETTINGS_SECTIONS.speed);

export function useSettingsPreferences() {
	const { t } = useTranslation();
	const { sizeUnit, setSizeUnit, tableViewSettings } = useStoragePreferences();
	const [preferences, setPreferences] = useState<Preferences>(
		defaultPreferences as Preferences,
	);
	// Last values loaded from / saved to qBittorrent, to detect unsaved edits.
	const [savedPreferences, setSavedPreferences] = useState<Preferences>(
		defaultPreferences as Preferences,
	);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		loadPreferences();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const loadPreferences = async () => {
		try {
			const prefs = await qbitClient.getPreferences() as Preferences;
			const loaded = {
				...defaultPreferences,
				...prefs,
				columns: getStoredTableSettings(tableViewSettings),
				sizeUnit: (sizeUnit as Preferences["sizeUnit"]) || "B",
				dl_limit:
					prefs.dl_limit > 0
						? Math.round(prefs.dl_limit / 1024)
						: prefs.dl_limit,
				up_limit:
					prefs.up_limit > 0
						? Math.round(prefs.up_limit / 1024)
						: prefs.up_limit,
				alt_dl_limit:
					prefs.alt_dl_limit > 0
						? Math.round(prefs.alt_dl_limit / 1024)
						: prefs.alt_dl_limit,
				alt_up_limit:
					prefs.alt_up_limit > 0
						? Math.round(prefs.alt_up_limit / 1024)
						: prefs.alt_up_limit,
			} as Preferences;
			setPreferences(loaded);
			setSavedPreferences(loaded);
		} catch (error) {
			console.error("Failed to load preferences:", error);
			toast.error(t("settings.loadFailed"));
		} finally {
			setLoading(false);
		}
	};

	/**
	 * Saves the fields of one section. `extra` holds write-only fields that are
	 * not part of `preferences` (e.g. the Web UI password). Resolves to whether
	 * the save succeeded.
	 */
	const handleSave = async (
		section: string,
		extra: Record<string, unknown> = {},
		options: { silent?: boolean } = {},
	): Promise<boolean> => {
		setSaving(true);
		try {
			const prefsToSave: Record<string, unknown> = {};

			setSizeUnit(preferences.sizeUnit);

			if (section === "table_view") prefsToSave.columns = preferences.columns;
			const fields: (keyof Preferences)[] =
				SETTINGS_SECTIONS[section as SettingsSection] ?? [];
			for (const field of fields) {
				const value = preferences[field];
				prefsToSave[field] =
					SPEED_FIELDS.has(field) && typeof value === "number" && value > 0
						? value * 1024
						: value;
			}

			await qbitClient.setPreferences({ ...prefsToSave, ...extra });
			setSavedPreferences((prev) => {
				const next = { ...prev };
				for (const field of fields)
					Object.assign(next, { [field]: preferences[field] });
				return next;
			});
			if (!options.silent)
				toast.success(
					t("settings.saved", {
						section: t(`settings.tabs.${section}` as TranslationKey),
					}),
				);
			return true;
		} catch (error) {
			console.error("Failed to save preferences:", error);
			toast.error(t("settings.saveFailed"));
			return false;
		} finally {
			setSaving(false);
		}
	};

	const updatePreference = <K extends keyof Preferences>(
		key: K,
		value: Preferences[K],
	) => {
		setPreferences((prev) => ({ ...prev, [key]: value }));
	};

	const dirtySections = (
		Object.keys(SETTINGS_SECTIONS) as SettingsSection[]
	).filter((section) =>
		(SETTINGS_SECTIONS[section] as (keyof Preferences)[]).some(
			(field) => preferences[field] !== savedPreferences[field],
		),
	);

	/** Puts back the last loaded/saved values of every section. */
	const discardChanges = () => {
		setPreferences((prev) => {
			const next = { ...prev };
			for (const fields of Object.values(SETTINGS_SECTIONS))
				for (const field of fields as (keyof Preferences)[])
					Object.assign(next, { [field]: savedPreferences[field] });
			return next;
		});
	};

	return {
		dirtySections,
		discardChanges,
		preferences,
		setPreferences,
		loading,
		saving,
		handleSave,
		updatePreference,
	};
}
