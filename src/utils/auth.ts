import { AUTH_TOKEN_KEY } from "../services/apiClient";

export const isAuthenticated = (): boolean => {
  if (typeof window === "undefined") {
    return false;
  }

  return window.localStorage.getItem(AUTH_TOKEN_KEY) !== null;
};
