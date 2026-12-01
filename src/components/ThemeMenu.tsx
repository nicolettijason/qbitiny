import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslation, type TranslationKey } from "@/i18n";

const THEMES: {
	value: "light" | "dark" | "system";
	label: TranslationKey;
	icon: typeof Sun;
}[] = [
	{ value: "light", label: "appearance.light", icon: Sun },
	{ value: "dark", label: "appearance.dark", icon: Moon },
	{ value: "system", label: "appearance.system", icon: Monitor },
];

/** Light / dark / system radio items, for any dropdown menu. */
export function ThemeRadioItems() {
	const { t } = useTranslation();
	const { theme, setTheme } = useTheme();
	return (
		<DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
			{THEMES.map(({ value, label, icon: Icon }) => (
				<DropdownMenuRadioItem key={value} value={value}>
					<Icon />
					{t(label)}
				</DropdownMenuRadioItem>
			))}
		</DropdownMenuRadioGroup>
	);
}

/** Header button: the icon shows the chosen theme, the menu changes it. */
export function ThemeMenu({ className }: { className?: string }) {
	const { t } = useTranslation();
	const { theme } = useTheme();
	const Icon = THEMES.find((item) => item.value === theme)?.icon ?? Monitor;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className={className}
					title={t("appearance.theme")}
					aria-label={t("appearance.theme")}
				>
					<Icon className="h-4 w-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<ThemeRadioItems />
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
