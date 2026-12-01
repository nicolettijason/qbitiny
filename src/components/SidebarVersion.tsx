import { useState } from "react";
import { RefreshCw } from "lucide-react";

import { toast } from "@/hooks/use-toast";
import { compareVersions, getLatestRelease } from "@/lib/github";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

const CURRENT_VERSION = import.meta.env.VITE_APP_VERSION || "1.0.0";

/**
 * Bottom of the desktop sidebar: the running version and a tiny button that
 * asks GitHub for the latest release. The answer comes as a toast; when a
 * newer release exists, the version line also links to it.
 */
export function SidebarVersion() {
	const { t } = useTranslation();
	const [checking, setChecking] = useState(false);
	const [newer, setNewer] = useState<{ version: string; url: string } | null>(
		null,
	);

	const check = async () => {
		setChecking(true);
		const release = await getLatestRelease();
		setChecking(false);
		if (!release) {
			toast.error(t("about.checkFailed"));
			return;
		}
		const latest = release.tag_name.replace(/^v/, "");
		if (compareVersions(CURRENT_VERSION, latest) === "outdated") {
			setNewer({ version: latest, url: release.html_url });
			toast.info(t("about.newVersion", { version: `v${latest}` }), {
				action: {
					label: t("about.downloadBuild"),
					onClick: () => window.open(release.zipUrl ?? release.html_url, "_blank"),
				},
			});
		} else {
			setNewer(null);
			toast.success(t("about.latest", { version: `v${CURRENT_VERSION}` }));
		}
	};

	return (
		<div className="px-3 pt-2 text-xs text-muted-foreground">
			<div className="flex items-center gap-1">
				<span className="tabular-nums">v{CURRENT_VERSION}</span>
				<button
					type="button"
					onClick={check}
					disabled={checking}
					title={t("about.checkUpdates")}
					aria-label={t("about.checkUpdates")}
					className="inline-flex size-5 items-center justify-center rounded-sm hover:text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
				>
					<RefreshCw className={cn("size-3", checking && "animate-spin")} />
				</button>
			</div>
			{newer && (
				<a
					href={newer.url}
					target="_blank"
					rel="noreferrer"
					className="text-state-downloading hover:underline"
				>
					{t("about.versionAvailable", { version: `v${newer.version}` })}
				</a>
			)}
		</div>
	);
}
