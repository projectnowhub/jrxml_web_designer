// Sign-in types: the signed-in user (GET /v2/account/me) and the token answer
// (POST /oauth2/token), as cdp-fe-app's platform-shell auth/types.ts.

import type { AuthClientConfig } from "@/config/auth.config";
import type { FileRef, Organisation, Role } from "@/types/entities";

export type AuthConfig = AuthClientConfig;

// The backend's CurrentUserDto
export interface AuthUser {
  id: string;
  username: string;
  firstName: string;
  lastName: string | null;
  email: string;
  mobileNo: string;
  dialCode: string | null;
  country: string | null;
  timeZoneId: string | null;
  avatar: FileRef | null;
  // The organisation's id: comes with the user, never chosen or shown in the app
  tenant: string;
  organization: Organisation;
  role: Role;
  // May manage users and create projects
  isOrganizationAdmin: boolean;
  createdBy?: string;
  createdDate?: string;
  lastModifiedBy?: string;
  lastModifiedDate?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
}

export interface LoginOptions {
  state?: string;
}
