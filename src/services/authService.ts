// Signing in and out (OAuth 2.0 + PKCE), as the CDP app's authService.ts
// (cdp-fe-app platform-shell/src/auth). The organisation comes from the
// signed-in user, never from the address.
//
//   1. Sign in        GET  /oauth2/authorize  (the browser goes there)   login
//   2. Token          POST /oauth2/token                                 exchangeCode
//   3. Signed-in user GET  /v2/account/me                                fetchUser
//   4. Sign out       GET  /logout (cancels the token), then
//                     GET  /logout?redirect_to=… (the browser goes there) logout

import { clearVerifier, generatePKCE, getVerifier, saveVerifier } from "../utils/pkce";
import { openUrl } from "@tauri-apps/plugin-opener";
import apiClient, { AUTH_TOKEN_KEY, AUTH_USER_KEY, getAccessToken, unwrap } from "./apiClient";
import { AUTH_CONFIG, WEB_APP_URL } from "../config/auth.config";
import type { ApiResponse } from "@/types/api";
import type { AuthUser, LoginOptions, TokenResponse } from "@/types/auth";
import { isDesktopApp } from "@/utils/desktopApp";
import { queryClient } from "../queries/queryClient";
import { USER_SETTINGS_STORAGE_KEYS, WORKING_COPY_STORAGE_KEY } from "@/constants/constants";
import { CHOSEN_PROJECT_STORAGE_KEY } from "@/stores/chosenProject";

export const login = async (options: LoginOptions = {}): Promise<void> => {
  const pkce = await generatePKCE();

  saveVerifier(pkce.verifier);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: AUTH_CONFIG.clientId,
    state: options.state ?? AUTH_CONFIG.state,
    code_challenge: pkce.challenge,
    code_challenge_method: "S256",
    redirect_uri: AUTH_CONFIG.redirectUri,
  });

  window.location.href = `${AUTH_CONFIG.authUrl}?${params.toString()}`;
};

export const exchangeCode = async (code: string): Promise<string> => {
  const verifier = getVerifier();

  if (!verifier) {
    throw new Error("PKCE verifier not found. Login session may have expired.");
  }

  const body = new URLSearchParams({
    code,
    code_verifier: verifier,
    client_id: AUTH_CONFIG.clientId,
    redirect_uri: AUTH_CONFIG.redirectUri,
    grant_type: "authorization_code",
  });

  const data = await apiClient.post<TokenResponse>(AUTH_CONFIG.tokenUrl, body, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });

  clearVerifier();

  return data.access_token;
};

// The signed-in user
export const fetchUser = async (): Promise<AuthUser> => {
  const user = unwrap(await apiClient.get<ApiResponse<AuthUser>>(AUTH_CONFIG.userUrl));
  // A wrong route can answer a web page (text) instead of the user: never keep that
  if (!user || typeof user !== "object" || !user.id) {
    throw new Error(`${AUTH_CONFIG.userUrl} did not answer a user`);
  }
  return user;
};

// Cancels the token on the server. The browser going to /logout can't send
// the login header, so this is asked first; a failure never stops signing out
// (the token then runs out by itself)
const revokeToken = async (): Promise<void> => {
  if (!getAccessToken()) return;
  try {
    await apiClient.get<void>(AUTH_CONFIG.logoutUri, { redirect: "manual", credentials: "include" });
  } catch {
    // The answer is a redirect that is not followed (or the server can't be reached)
  }
};

export const logout = async (redirectTo = "/login"): Promise<void> => {
  await revokeToken();

  localStorage.removeItem(AUTH_USER_KEY);
  localStorage.removeItem(AUTH_TOKEN_KEY);
  // The next person to sign in never sees this one's projects or data
  queryClient.clear();
  // The user's Default Settings are on the server: the next person gets theirs
  USER_SETTINGS_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  // The open template's working copy is this user's
  localStorage.removeItem(WORKING_COPY_STORAGE_KEY);
  // The project picked for Preview PDF was this session's
  sessionStorage.removeItem(CHOSEN_PROJECT_STORAGE_KEY);

  const isTauri = isDesktopApp();

  const target = isTauri
    ? "cdp-report-app://"
    : `${window.location.origin}${redirectTo}`;

  const url = `${AUTH_CONFIG.logoutUri}?redirect_to=${encodeURIComponent(target)}`;

  if (isTauri) {
    await openUrl(url);
  } else {
    window.location.href = url;
  }
};

// The desktop app signs in through the browser: the web app's /desktop-login
// page, which hands the token back (deep link, App.vue)
export const desktopLogin = (): Promise<void> => openUrl(`${WEB_APP_URL}/desktop-login`);
