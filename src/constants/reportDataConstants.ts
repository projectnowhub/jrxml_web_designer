// Report Data constants: page sizes, fetch plans and the entities read
// through a contract. No browser code (the report engine bundles this file).

import { Entity } from "@/enums/entityName";

// The page size the CDP app's lists use (every project request asks for this)
export const JMIX_PAGE_SIZE = 30;

// Sample rows the AI asks for (the canvas shows CANVAS_SAMPLE_ROWS): every
// project's, as a template has no project; the PDF reads every row of the
// project chosen in Preview PDF itself
export const SAMPLE_ROWS_LIMIT = 5;

// Rows a page of the setup popup's grid starts with (every project's), and
// Preview PDF's side panel (the chosen project's)
export const TABLE_ROWS_LIMIT = 25;

// Rows per page in the setup popup's grid (as the CDP app's tables page)
export const TABLE_PAGE_SIZES: readonly number[] = [25, 50, 100];

// The most rows one request asks for (the largest page)
export const TABLE_MAX_PAGE_SIZE = 100;

// The project fetch plan: the whole project (what the CDP app's project page
// reads), so the list's rows already hold everything Report Data shows
export const PROJECT_DETAILS_FETCH_PLAN = "project-details-fp";

// The fetch plans the CDP app's lists ask for. Every other list there sends
// none, so the server uses its default plan (the entity's own fields). Asking
// for a plan the server doesn't have fails (500 "FetchPlan … not found"), so
// only these are named.
export const LIST_FETCH_PLANS: Readonly<Record<string, string>> = {
  [Entity.PROCUREMENT_REGISTER]: "procurementRegister-list-fp",
  [Entity.RISK_REGISTER]: "riskRegister-list-fp",
  [Entity.QAQC_REGISTER]: "qaQcRegister-list-fp",
  [Entity.ISSUE_REGISTER]: "issueRegister-list-fp",
  [Entity.PROJECT]: "project-list-fp",
  [Entity.STAKEHOLDER]: "company-list-fp",
};

// Entities whose records belong to a contract, not straight to a project:
// their project is reached through the contract, as the CDP app's payment,
// variation order, final account and LAD lists filter them
export const CONTRACT_ENTITIES: readonly string[] = [
  Entity.PAYMENT,
  Entity.VARIATION_ORDER,
  Entity.FINAL_ACCOUNT,
  Entity.LAD_REPORT,
];

// The property holding a record's project id
export const PROJECT_ID_PROPERTY = "project.id";
export const CONTRACT_PROJECT_ID_PROPERTY = "contract.project.id";

// The project manager's columns (the Project Manager list, one row)
export const MANAGER_FIELDS = ["name", "designation", "email", "phone", "country"] as const;

// The project's own lists a list table can show (rows from the project record)
export const PROJECT_LIST_KEYS: readonly string[] = ["manager", "team", "companies", "contracts"];

// The most rows one table prints (its report band's maxRows)
export const REPORT_ROWS_LIMIT = 5000;

// Tables not offered in this version (Report Data, the setup popups, the AI):
// the project record itself (cdp_Project), not needed for now
// Payment, Variation Order and Final Account (rows inside a contract,
// contracts.payments…) are hidden too for now (2026-12-02: the backend works
// on their bands next); a template already using one keeps it
// LAD too (2026-12-02: used later)
export const HIDDEN_TABLE_ENTITIES: readonly string[] = [
  Entity.PROJECT,
  Entity.PAYMENT,
  Entity.VARIATION_ORDER,
  Entity.FINAL_ACCOUNT,
  Entity.LAD_REPORT,
];

// The project's lists not offered in Report Data for now (2026-12-02): its
// Contracts list (the Contract table shows them, with every column); a
// template already using one keeps it
export const HIDDEN_PROJECT_LISTS: readonly string[] = ["contracts"];

// Columns of the project's lists not offered for now, by list (2026-12-02:
// the companies' business types, used later)
export const HIDDEN_PROJECT_LIST_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  companies: ["businessTypes"],
};
