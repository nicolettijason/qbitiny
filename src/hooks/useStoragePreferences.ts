import { useStorage } from "@/contexts/StorageContext";
import { useTranslation } from "@/i18n";

/**
 * Hook to access and update storage preferences
 */
export function useStoragePreferences() {
	const storage = useStorage();
	const { t } = useTranslation();

	return {
		// Byte symbol of the UI language: "B" (KB, MB…) in English, "o"
		// (Ko, Mo…) in French. Not a setting any more.
		sizeUnit: t("units.byte"),
		interactiveTabTitle: storage.qbitwebberInteractiveTabTitle,
		setInteractiveTabTitle: storage.setQbitwebberInteractiveTabTitle,
		tableViewSettings: storage.qbitwebberTableViewSettings,
		setTableViewSettings: storage.setQbitwebberTableViewSettings,
		torrentListDefaults: storage.qbitinyTorrentListDefaults,
		setTorrentListDefaults: storage.setQbitinyTorrentListDefaults,
	};
}
