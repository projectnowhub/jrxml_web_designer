// cdp-fe-app Entities/Organisation/organisation.entity.ts
import type { BaseEntity } from "./base";

export const SubscriptionStatus = {
  UPCOMING: "UPCOMING",
  ACTIVE: "ACTIVE",
  EXPIRED: "EXPIRED",
  SUSPENDED: "SUSPENDED",
  CANCELLED: "CANCELLED",
} as const;
export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

export interface Plan {
  id: string;
  name: string;
  planPrice: number;
  durationDays: number;
  allottedProjectCount: number;
  allottedUserCount: number;
}

export interface Subscription {
  id: string;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  price?: number | null;
  projectCount?: number;
  userCount?: number;
  plan: Plan;
  organization?: { id: string };
}

export interface Organisation extends BaseEntity {
  orgID?: string;
  name: string;
  companySSMNo?: string | null;
  sstNo?: string | null;
  tinNo?: string | null;
  msicCode?: string | null;
  contractAdminFirstName: string;
  contractAdminLastName?: string | null;
  contractAdminEmail: string;
  email: string;
  mobileNo: string;
  dialCode: string;
  country: string;
  secondaryMobileNo?: string | null;
  secondaryDialCode?: string | null;
  secondaryCountry?: string | null;
  website?: string | null;
  subscriptions?: Subscription[];
  // The full subscription, with its plan
  activeSubscription?: Subscription;
}
