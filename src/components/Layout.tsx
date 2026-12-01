import { useEffect, useMemo, useState } from "react";
import {
	Download,
	Plus,
	Search,
	FileText,
	Settings,
	Radio,
	LogOut,
	Loader2,
	Turtle,
	Ellipsis,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeMenu, ThemeRadioItems } from "@/components/ThemeMenu";
import { SpeedReadout } from "@/components/SpeedReadout";
import { SidebarVersion } from "@/components/SidebarVersion";
import { cn } from "@/lib/utils";
import type { Tab } from "@/lib/router";
import { useAuth } from "@/hooks/useAuth";
import {
	useAltSpeedLimits,
	useToggleAltSpeedLimits,
	useTransferInfo,
} from "@/hooks/useApi";
import { useStoragePreferences } from "@/hooks/useStoragePreferences";
import { formatSize } from "@/helpers";
import { useTranslation } from "@/i18n";

interface LayoutProps {
	activeTab: Tab;
	onTabChange: (tab: Tab) => void;
	children: React.ReactNode;
}

/** Transfer info is polled every 3 s: 20 samples = the last minute. */
const SPARKLINE_SAMPLES = 20;

/** Tabs kept in the mobile bottom bar; the others go in its "More" menu. */
const MOBILE_BAR_TABS: Tab[] = ["torrents", "add", "search", "rss"];

export function Layout({ activeTab, onTabChange, children }: LayoutProps) {
	const { t } = useTranslation();
	// No logout when qBittorrent bypasses authentication: the next request
	// would get a new session anyway.
	const { logout, authBypassed } = useAuth();
	const { sizeUnit, interactiveTabTitle } = useStoragePreferences();
	const { data: transferInfo, dataUpdatedAt } =
		useTransferInfo(interactiveTabTitle);
	const { data: altSpeedLimits } = useAltSpeedLimits();
	const toggleAltSpeedLimits = useToggleAltSpeedLimits();

	const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
		{
			id: "torrents",
			label: t("nav.torrents"),
			icon: <Download className="h-5 w-5" />,
		},
		{ id: "add", label: t("nav.add"), icon: <Plus className="h-5 w-5" /> },
		{ id: "rss", label: t("nav.rss"), icon: <Radio className="h-5 w-5" /> },
		{ id: "search", label: t("nav.search"), icon: <Search className="h-5 w-5" /> },
		{ id: "logs", label: t("nav.logs"), icon: <FileText className="h-5 w-5" /> },
		{
			id: "settings",
			label: t("nav.settings"),
			icon: <Settings className="h-5 w-5" />,
		},
	];

	// Last minute of global speeds (one sample per poll) for the sparklines.
	// Keyed on the fetch time: React Query keeps the same object when the
	// values did not change, and a steady speed is still a sample.
	const [speedHistory, setSpeedHistory] = useState<{
		updatedAt: number;
		dl: number[];
		up: number[];
	}>({ updatedAt: 0, dl: [], up: [] });
	if (transferInfo && dataUpdatedAt !== speedHistory.updatedAt) {
		setSpeedHistory({
			updatedAt: dataUpdatedAt,
			dl: [...speedHistory.dl, transferInfo.dl_info_speed].slice(-SPARKLINE_SAMPLES),
			up: [...speedHistory.up, transferInfo.up_info_speed].slice(-SPARKLINE_SAMPLES),
		});
	}

	const moreTabActive = !MOBILE_BAR_TABS.includes(activeTab);
	const mobileTabClass =
		"flex flex-col items-center justify-center gap-1 px-1 py-1 min-w-14 min-h-11 rounded-md cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

	const transferInfoData = useMemo(() => {
		if (!transferInfo) return null;
		return {
			dlSpeed: formatSize(transferInfo.dl_info_speed, sizeUnit) + "/s",
			dlData: formatSize(transferInfo.dl_info_data, sizeUnit),
			upSpeed: formatSize(transferInfo.up_info_speed, sizeUnit) + "/s",
			upData: formatSize(transferInfo.up_info_data, sizeUnit),
		};
	}, [transferInfo, sizeUnit]);

	useEffect(() => {
		if (interactiveTabTitle) {
			document.title = `DL: ${transferInfoData?.dlSpeed || "-"} | UP: ${transferInfoData?.upSpeed || "-"}`;
		} else {
			document.title = "qbitiny";
		}
	}, [interactiveTabTitle, transferInfoData]);

	return (
		<div className="min-h-screen bg-background">
			{/* Header */}
			<header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
				{/* Logo | speeds | controls. Desktop: a 1fr/auto/1fr grid keeps the
				    speeds centred in the header; mobile: equal gaps between the three. */}
				<div className="flex h-14 items-center justify-between gap-3 px-4 md:grid md:grid-cols-[1fr_auto_1fr]">
					<h1
						// Silkscreen's ink sits low in its line box: lift it onto the
						// header's centre line, level with the icons and figures.
						className="font-normal leading-none text-lg sm:text-2xl -translate-y-px sm:-translate-y-[1.5px]"
						style={{ fontFamily: "Silkscreen" }}
					>
						qbitiny
					</h1>

					{/* Transfer stats */}
					<div className="flex items-center justify-center">
						{transferInfo ? (
							<div className="flex items-center gap-3 sm:gap-5">
								<SpeedReadout
									direction="down"
									idle={!transferInfo.dl_info_speed}
									label={t("detail.download")}
									speed={transferInfoData?.dlSpeed ?? ""}
									total={transferInfoData?.dlData ?? ""}
									history={speedHistory.dl}
									max={Math.max(...speedHistory.dl, 0) * 1.25}
								/>
								<SpeedReadout
									direction="up"
									idle={!transferInfo.up_info_speed}
									label={t("detail.upload")}
									speed={transferInfoData?.upSpeed ?? ""}
									total={transferInfoData?.upData ?? ""}
									history={speedHistory.up}
									max={Math.max(...speedHistory.up, 0) * 1.25}
								/>
							</div>
						) : (
							<Loader2 className="animate-spin h-5 w-5 text-muted-foreground" />
						)}
					</div>

					<div className="flex items-center justify-end gap-1">
						{/* Alternative speed limits toggle */}
						<Button
							variant={altSpeedLimits ? "secondary" : "ghost"}
							size="icon"
							className={cn(
								"h-8 w-8",
								altSpeedLimits && "text-orange-500 hover:text-orange-500",
							)}
							onClick={() => toggleAltSpeedLimits.mutate()}
							disabled={toggleAltSpeedLimits.isPending}
							title={
								altSpeedLimits
									? t("layout.altSpeedOn")
									: t("layout.altSpeedOff")
							}
							aria-pressed={!!altSpeedLimits}
							aria-label={t("layout.altSpeed")}
						>
							<Turtle className="h-4 w-4" />
						</Button>
						<ThemeMenu className="h-8 w-8 hidden md:inline-flex" />
					</div>
				</div>

			</header>

			{/* Desktop sidebar + main content */}
			<div className="flex">
				{/* Desktop sidebar */}
				<aside
					className="hidden md:flex w-48 flex-col border-r p-2 gap-1 sticky top-14 self-start h-[calc(100vh-56px)] overflow-y-auto pb-4"
					aria-label={t("layout.navigation")}
				>
					{tabs.map((tab) => (
						<Button
							key={tab.id}
							variant={activeTab === tab.id ? "secondary" : "ghost"}
							className="justify-start gap-2"
							aria-current={activeTab === tab.id ? "page" : undefined}
							onClick={() => onTabChange(tab.id)}
						>
							{tab.icon}
							{tab.label}
						</Button>
					))}
					<div className="flex-1" />
					{!authBypassed && (
						<Button
							variant="ghost"
							className="justify-start gap-2 text-destructive hover:text-destructive mt-1"
							onClick={logout}
						>
							<LogOut className="h-5 w-5" />
							{t("layout.logout")}
						</Button>
					)}
					<SidebarVersion />
				</aside>

				{/* Main content */}
				<main className="flex-1 min-w-0 p-4 pb-24 md:pb-4">{children}</main>
			</div>

			{/* Mobile bottom nav: main tabs + "More" (other tabs, theme, logout) */}
			<nav
				className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
				aria-label={t("layout.navigation")}
			>
				<div className="flex justify-around py-1.5">
					{tabs
						.filter((tab) => MOBILE_BAR_TABS.includes(tab.id))
						.map((tab) => (
							<button
								key={tab.id}
								className={cn(
									mobileTabClass,
									activeTab === tab.id
										? "text-primary"
										: "text-muted-foreground hover:text-foreground",
								)}
								onClick={() => onTabChange(tab.id)}
								aria-current={activeTab === tab.id ? "page" : undefined}
							>
								{tab.icon}
								<span className="text-[11px] leading-none">{tab.label}</span>
							</button>
						))}
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<button
								className={cn(
									mobileTabClass,
									moreTabActive
										? "text-primary"
										: "text-muted-foreground hover:text-foreground",
								)}
								aria-current={moreTabActive ? "page" : undefined}
							>
								<Ellipsis className="h-5 w-5" />
								<span className="text-[11px] leading-none">{t("nav.more")}</span>
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent side="top" align="end" className="w-56 mb-1">
							{tabs
								.filter((tab) => !MOBILE_BAR_TABS.includes(tab.id))
								.map((tab) => (
									<DropdownMenuItem
										key={tab.id}
										onSelect={() => onTabChange(tab.id)}
										className={cn(activeTab === tab.id && "bg-accent")}
									>
										{tab.icon}
										{tab.label}
									</DropdownMenuItem>
								))}
							<DropdownMenuSeparator />
							<DropdownMenuLabel className="text-xs text-muted-foreground">
								{t("appearance.theme")}
							</DropdownMenuLabel>
							<ThemeRadioItems />
							{!authBypassed && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuItem variant="destructive" onSelect={logout}>
										<LogOut />
										{t("layout.logout")}
									</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</nav>
		</div>
	);
}
