import React, {
	createContext,
	useContext,
	useState,
	useEffect,
	useRef,
	ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { qbitClient } from "@/lib/api";
import { resetTorrentSync } from "@/hooks/useApi";
import { useStorage } from "@/contexts/StorageContext";

interface AuthContextType {
	isAuthenticated: boolean;
	isLoading: boolean;
	/** The session ended by itself (not a logout): the login form says so. */
	sessionExpired: boolean;
	/** qBittorrent does not require authentication for this client. */
	authBypassed: boolean;
	username: string;
	login: (
		username: string,
		password: string,
		rememberMe: boolean,
	) => Promise<void>;
	logout: () => Promise<void>;
	/** Re-checks the bypass after the authentication settings changed. */
	refreshAuthBypass: () => Promise<void>;
	/**
	 * Keeps the client (and the remembered password, if any) in sync after the
	 * Web UI credentials were changed in the settings.
	 */
	updateCredentials: (username: string, password?: string) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
	const [isAuthenticated, setIsAuthenticated] = useState(false);
	const [isLoading, setIsLoading] = useState(true);
	const [authBypassed, setAuthBypassed] = useState(false);
	const [sessionExpired, setSessionExpired] = useState(false);
	const storage = useStorage();
	const queryClient = useQueryClient();
	const initialized = useRef(false);

	// Data of the previous session must not show up after logging in again.
	const clearSessionData = () => {
		queryClient.clear();
		resetTorrentSync();
	};

	// The session expired and could not be renewed (no remembered password,
	// or it was refused): back to the login form instead of a UI whose
	// requests all fail.
	useEffect(
		() =>
			qbitClient.onAuthLost(() => {
				setIsAuthenticated(false);
				setSessionExpired(true);
				clearSessionData();
			}),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[],
	);

	// On startup: if qBittorrent bypasses authentication for this client,
	// there is nothing to log into (nor out of). Otherwise reuse qBittorrent's
	// session cookie if it is still valid, else log in with the remembered
	// credentials (if "Remember me" was ticked). Either way, the client can then
	// log in again by itself when the session expires.
	useEffect(() => {
		if (initialized.current) return;
		initialized.current = true;

		const restoreSession = async () => {
			const { qbitUser, qbitPass } = storage;
			if (qbitUser) qbitClient.setCredentials(qbitUser, qbitPass);
			if (await qbitClient.checkAuthBypass()) {
				setAuthBypassed(true);
				return true;
			}
			if (await qbitClient.checkSession()) return true;
			if (qbitUser && qbitPass) {
				// Only forget the password when qBittorrent refused it, not when
				// it could not be reached or banned this IP for a while.
				const success = await qbitClient.login().catch(() => null);
				if (success === false) storage.setQbitPass("");
				return !!success;
			}
			return false;
		};

		restoreSession()
			.then(setIsAuthenticated)
			.finally(() => setIsLoading(false));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const login = async (
		newUsername: string,
		password: string,
		rememberMe: boolean,
	) => {
		// No global isLoading here: it would swap the LoginForm for the startup
		// spinner and remount it, losing its error message. The form shows its
		// own pending state.
		storage.setQbitUser(newUsername);
		qbitClient.setCredentials(newUsername, password);
		const success = await qbitClient.login();
		if (!success) throw new Error("invalid_credentials");
		storage.setQbitPass(rememberMe ? password : "");
		setSessionExpired(false);
		setIsAuthenticated(true);
	};

	const logout = async () => {
		storage.setQbitPass("");
		try {
			await qbitClient.logout();
		} catch (error) {
			// Server unreachable: the local session is dropped all the same.
			console.error("Logout failed:", error);
		} finally {
			setIsAuthenticated(false);
			setSessionExpired(false);
			clearSessionData();
		}
	};

	const refreshAuthBypass = async () => {
		setAuthBypassed(await qbitClient.checkAuthBypass());
	};

	const updateCredentials = (newUsername: string, password?: string) => {
		qbitClient.setCredentials(newUsername, password);
		storage.setQbitUser(newUsername);
		if (password && storage.qbitPass) storage.setQbitPass(password);
	};

	return (
		<AuthContext.Provider
			value={{
				isAuthenticated,
				isLoading,
				sessionExpired,
				authBypassed,
				username: qbitClient.getUsername(),
				login,
				logout,
				refreshAuthBypass,
				updateCredentials,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
}

export function useAuth() {
	const context = useContext(AuthContext);
	if (!context) {
		throw new Error("useAuth must be used within an AuthProvider");
	}
	return context;
}
