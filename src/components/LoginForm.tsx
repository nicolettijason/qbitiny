import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useStorage } from "@/contexts/StorageContext";
import { useTranslation } from "@/i18n";

export function LoginForm() {
	const { t } = useTranslation();
	const storage = useStorage();
	const [username, setUsername] = useState(storage.qbitUser);
	const [password, setPassword] = useState("");
	const [rememberMe, setRememberMe] = useState(true);
	const [showPassword, setShowPassword] = useState(false);
	const [error, setError] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const { login, sessionExpired } = useAuth();

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError("");
		setIsSubmitting(true);

		try {
			// On success the form unmounts (App shows the main UI).
			await login(username, password, rememberMe);
		} catch (err) {
			const message = err instanceof Error ? err.message : "";
			setError(
				message === "invalid_credentials"
					? t("login.invalidCredentials")
					: message === "banned"
						? t("login.banned")
						: t("login.failed"),
			);
			setIsSubmitting(false);
		}
	};

	return (
		<div className="min-h-screen flex items-center justify-center bg-background p-4">
			<Card className="w-full max-w-sm">
				<CardHeader className="space-y-1">
					<CardTitle
						className="text-2xl text-center font-normal"
						style={{ fontFamily: "Silkscreen" }}
					>
						qbitiny
					</CardTitle>
					<CardDescription className="text-center">
						{t("login.subtitle")}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form onSubmit={handleSubmit} className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="username">{t("login.username")}</Label>
							<Input
								id="username"
								type="text"
								autoComplete="username"
								autoFocus={!storage.qbitUser}
								value={username}
								onChange={(e) => setUsername(e.target.value)}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="password">{t("login.password")}</Label>
							<div className="relative">
								<Input
									id="password"
									type={showPassword ? "text" : "password"}
									autoComplete="current-password"
									autoFocus={!!storage.qbitUser}
									className="pr-10"
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									aria-invalid={!!error}
									aria-describedby={error ? "login-error" : undefined}
									required
								/>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="absolute right-0 top-0 h-full w-10 text-muted-foreground hover:bg-transparent"
									onClick={() => setShowPassword((v) => !v)}
									aria-label={
										showPassword ? t("login.hidePassword") : t("login.showPassword")
									}
									aria-pressed={showPassword}
								>
									{showPassword ? (
										<EyeOff className="h-4 w-4" />
									) : (
										<Eye className="h-4 w-4" />
									)}
								</Button>
							</div>
						</div>
						<div className="flex items-center space-x-2">
							<Checkbox
								id="remember_me"
								checked={rememberMe}
								onCheckedChange={(checked) => setRememberMe(!!checked)}
							/>
							<Label htmlFor="remember_me" className="font-normal">
								{t("login.rememberMe")}
							</Label>
						</div>
						{sessionExpired && !error && (
							<p role="status" className="text-sm text-muted-foreground">
								{t("login.sessionExpired")}
							</p>
						)}
						{error && (
							<p id="login-error" role="alert" className="text-sm text-destructive">
								{error}
							</p>
						)}
						<Button type="submit" className="w-full" disabled={isSubmitting}>
							{isSubmitting ?t("login.connecting") : t("login.connect")}
						</Button>
					</form>
				</CardContent>
			</Card>
		</div>
	);
}
