import { useEffect, useEffectEvent, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
	useSettingsPreferences,
	type SettingsSection,
} from "@/hooks/useSettingsPreferences";
import { setNavigationGuard } from "@/lib/router";
import { toast } from "@/hooks/use-toast";
import { GeneralTab } from "./GeneralTab";
import { QueueingSettingsTab } from "./QueueingSettingsTab";
import { SpeedSettingsTab } from "./SpeedSettingsTab";
import { ConnectionSettingsTab } from "./ConnectionSettingsTab";
import { AboutSettingsTab } from "./AboutSettingsTab";
import { useTranslation } from "@/i18n";

type SettingsTab = "general" | "queueing" | "speed" | "connection" | "about";

/** Settings tab showing each section (General holds the authentication card). */
const TAB_OF_SECTION: Record<SettingsSection, SettingsTab> = {
	general: "general",
	authentication: "general",
	queueing: "queueing",
	speed: "speed",
	connection: "connection",
};

export function SettingsView() {
	const { t } = useTranslation();
	const {
		preferences,
		loading,
		saving,
		handleSave,
		updatePreference,
		dirtySections,
		discardChanges,
		newPassword,
		setNewPassword,
	} = useSettingsPreferences();
	const [savingAll, setSavingAll] = useState(false);

	const dirtyTabs = new Set(dirtySections.map((s) => TAB_OF_SECTION[s]));
	const isDirty = dirtySections.length > 0;
	// The authentication card has its own confirmation (lock-out risk): it is
	// never saved from the bar.
	const savable = dirtySections.filter((s) => s !== "authentication");

	// Unsaved edits: ask before leaving the tab or closing the page.
	const confirmLeave = useEffectEvent(
		() => !isDirty || window.confirm(t("settings.unsaved.leaveConfirm")),
	);
	const warnOnUnload = useEffectEvent((e: BeforeUnloadEvent) => {
		if (isDirty) e.preventDefault();
	});
	useEffect(() => {
		const removeGuard = setNavigationGuard(confirmLeave);
		window.addEventListener("beforeunload", warnOnUnload);
		return () => {
			removeGuard();
			window.removeEventListener("beforeunload", warnOnUnload);
		};
	}, []);

	const handleSaveAll = async () => {
		setSavingAll(true);
		let ok = true;
		for (const section of savable)
			ok = (await handleSave(section, {}, { silent: true })) && ok;
		setSavingAll(false);
		if (ok) toast.success(t("settings.unsaved.saved"));
	};

	if (loading) {
		return (
			<div className="flex justify-center py-8">
				<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
			</div>
		);
	}

	// Five equal columns, no scrolling: on narrow screens the labels get
	// smaller and may wrap onto two lines ("File d'attente") instead.
	const triggerClass =
		"min-w-0 h-auto py-1.5 px-1 sm:px-2 text-xs sm:text-sm whitespace-normal leading-tight text-center";

	const tabLabel = (tab: SettingsTab) => (
		<>
			{t(`settings.tabs.${tab}`)}
			{dirtyTabs.has(tab) && (
				<>
					<span
						className="size-1.5 rounded-full bg-state-paused"
						aria-hidden="true"
					/>
					<span className="sr-only">{t("settings.unsaved.tabHint")}</span>
				</>
			)}
		</>
	);

	return (
		<div className="max-w-4xl mx-auto space-y-4">
			<Tabs defaultValue="general" className="w-full">
				<TabsList className="grid w-full grid-cols-5 group-data-[orientation=horizontal]/tabs:h-auto">
					<TabsTrigger value="general" className={triggerClass}>{tabLabel("general")}</TabsTrigger>
					<TabsTrigger value="queueing" className={triggerClass}>{tabLabel("queueing")}</TabsTrigger>
					<TabsTrigger value="speed" className={triggerClass}>{tabLabel("speed")}</TabsTrigger>
					<TabsTrigger value="connection" className={triggerClass}>{tabLabel("connection")}</TabsTrigger>
					<TabsTrigger value="about" className={triggerClass}>{tabLabel("about")}</TabsTrigger>
				</TabsList>

				<TabsContent value="general">
					<GeneralTab
						preferences={preferences}
						saving={saving}
						onUpdatePreference={updatePreference}
						onSave={handleSave}
						newPassword={newPassword}
						onNewPasswordChange={setNewPassword}
					/>
				</TabsContent>

				<TabsContent value="queueing">
					<QueueingSettingsTab
						preferences={preferences}
						saving={saving}
						onUpdatePreference={updatePreference}
						onSave={() => handleSave("queueing")}
					/>
				</TabsContent>

				<TabsContent value="speed">
					<SpeedSettingsTab
						preferences={preferences}
						saving={saving}
						onUpdatePreference={updatePreference}
						onSave={() => handleSave("speed")}
					/>
				</TabsContent>

				<TabsContent value="connection">
					<ConnectionSettingsTab
						preferences={preferences}
						saving={saving}
						onUpdatePreference={updatePreference}
						onSave={() => handleSave("connection")}
					/>
				</TabsContent>

				<TabsContent value="about">
					<AboutSettingsTab />
				</TabsContent>
			</Tabs>

			{isDirty && (
				<>
					{/* Keeps the last card visible above the bar. */}
					<div className="h-16" aria-hidden="true" />
					<div
						role="region"
						aria-label={t("settings.unsaved.title")}
						className="fixed z-30 bottom-20 md:bottom-6 left-1/2 md:left-[calc(50%+6rem)] -translate-x-1/2 w-[calc(100vw-2rem)] max-w-xl flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-xl border bg-popover text-popover-foreground shadow-lg animate-in fade-in-0 slide-in-from-bottom-2"
					>
						<div className="basis-full sm:basis-auto sm:flex-1 text-sm">
							<p className="font-medium">{t("settings.unsaved.title")}</p>
							<p className="text-muted-foreground">
								{dirtySections
									.map((s) => t(`settings.tabs.${s}`))
									.join(", ")}
							</p>
							{dirtySections.includes("authentication") && (
								<p className="text-muted-foreground">
									{t("settings.unsaved.authHint")}
								</p>
							)}
						</div>
						<Button variant="ghost" size="sm" className="ml-auto sm:ml-0" onClick={discardChanges}>
							{t("settings.unsaved.discard")}
						</Button>
						{savable.length > 0 && (
							<Button size="sm" onClick={handleSaveAll} disabled={savingAll || saving}>
								{savingAll && <Loader2 className="h-4 w-4 animate-spin" />}
								{t("settings.unsaved.save")}
							</Button>
						)}
					</div>
				</>
			)}
		</div>
	);
}
