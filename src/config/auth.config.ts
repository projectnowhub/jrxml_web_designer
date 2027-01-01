import { API_ROUTES, apiUrl } from "./apiConfig";
import { isDesktopApp } from "@/utils/desktopApp";

export interface AuthClientConfig {
  clientId: string;
  authUrl: string;
  tokenUrl: string;
  userUrl: string;
  redirectUri: string;
  logoutUri: string;
  state: string;
}

export const AUTH_CONFIG: AuthClientConfig = {
  // The same for every organisation, as the CDP app
  clientId: import.meta.env.VITE_OAUTH_CLIENT_ID || "cdp-web",
  authUrl: apiUrl(API_ROUTES.authorize),
  tokenUrl: apiUrl(API_ROUTES.token),
  userUrl: apiUrl(API_ROUTES.currentUser),
  // The server accepts only the addresses it knows (exact match)
  redirectUri: `${window.location.origin}/callback`,
  logoutUri: apiUrl(API_ROUTES.logout),
  state: isDesktopApp() ? "DESKTOP" : "WEB",
};

// The web app's address: the desktop app opens its sign-in page there
export const WEB_APP_URL: string = (import.meta.env.VITE_WEB_APP_URL || "http://localhost:1420").replace(/\/+$/, "");
