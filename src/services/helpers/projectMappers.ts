// Project mappers: how the designer names a CDP project and turns one into
// what Report Data shows (summary, details, lists, place). No API calls here:
// the requests are in services/reportDataService.ts.

import i18n, { LOCALE_TAGS, type AppLocale } from "@/i18n";
import { HIDDEN_PROJECT_LIST_COLUMNS, HIDDEN_PROJECT_LISTS, MANAGER_FIELDS } from "@/constants/reportDataConstants";
import type { ProjectDetails, ProjectDetailsInput, ProjectField, ProjectLocation, ProjectSummary, ProjectTable, ProjectRecord } from "@/types/dataSource";

const t = i18n.global.t;
const te = i18n.global.te;

// How the designer names a project (kept in templates as com.cdp.projects,
// and in tables' and charts' binding.projectId): its UUID, project.id
export const projectKey = (project: ProjectRecord): string => project.id;

export const toProjectSummary = (project: ProjectDetailsInput): ProjectSummary => ({
  id: project.id,
  name: project.projectTitle || project.projectId || project.id,
  code: project.projectId || "",
});

// The details Report Data offers, in the CDP project form's order
const DETAIL_FIELDS: { key: string; type: ProjectField["type"] }[] = [
  { key: "name", type: "text" },
  { key: "code", type: "text" },
  { key: "status", type: "text" },
  { key: "manager", type: "text" },
  { key: "startDate", type: "text" },
  { key: "finishDate", type: "text" },
  { key: "description", type: "longText" },
  { key: "scope", type: "longText" },
  { key: "milestones", type: "longText" },
];

// The project form's rich texts (scope, milestones): printed as plain text, a line per paragraph
function htmlToText(html: string): string {
  if (!html.includes("<")) return html.trim();
  const withBreaks = html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6])>/gi, "\n");
  const text = new DOMParser().parseFromString(withBreaks, "text/html").body.textContent ?? "";
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

// The status as the CDP app shows it ("Planned", "On Hold")
function toStatusLabel(status: string): string {
  const key = `reportData.projectStatus.${status.toLowerCase()}`;
  if (te(key)) return t(key);
  return status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ");
}

// Empty texts count as no value (dropping one is refused with a message)
const textOrNull = (value: string | null | undefined) => (value?.trim() ? value.trim() : null);

const richTextOrNull = (html: string | null | undefined) => (html ? textOrNull(htmlToText(html)) : null);

// The day of a date as yyyy-MM-dd (what a linked date is written from in the
// look the user chose); null when there is none
function isoDayOrNull(value: string | null | undefined): string | null {
  const day = /^(\d{4}-\d{2}-\d{2})/.exec(value ?? "")?.[1];
  return day ?? null;
}

// A date as people write it ("15 Jan 2025"), in the app's language
function formatProjectDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return textOrNull(value);
  const locale = LOCALE_TAGS[i18n.global.locale.value as AppLocale] ?? LOCALE_TAGS.en;
  return date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function toProjectLocation(project: ProjectDetailsInput): ProjectLocation | null {
  const location: ProjectLocation = {
    country: textOrNull(project.country),
    state: textOrNull(project.state),
    city: textOrNull(project.city),
    address: textOrNull(project.projectLocation),
    latitude: textOrNull(project.latitude),
    longitude: textOrNull(project.longitude),
  };
  return Object.values(location).some((v) => v !== null) ? location : null;
}

const toPlainText = (value: string | number | null | undefined) => (value === null || value === undefined ? "" : String(value).trim());

// A phone number as the CDP app shows it ("+82 3498655467")
const formatPhone = (dialCode?: string, mobileNo?: string) => [dialCode, mobileNo].map(toPlainText).filter(Boolean).join(" ");

// An amount with two decimals ("50,064,306.96"); contracts carry no currency
function formatAmount(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const locale = LOCALE_TAGS[i18n.global.locale.value as AppLocale] ?? LOCALE_TAGS.en;
  return value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// The project's lists Report Data offers: less the lists and the columns
// hidden for now (HIDDEN_PROJECT_LISTS, HIDDEN_PROJECT_LIST_COLUMNS). The
// project's details keep every list, so a list table already in a template
// keeps its rows
export function toOfferedProjectLists(tables: ProjectTable[]): ProjectTable[] {
  return tables
    .filter((table) => !HIDDEN_PROJECT_LISTS.includes(table.key))
    .map((table) => {
      const hidden = HIDDEN_PROJECT_LIST_COLUMNS[table.key] ?? [];
      const keys = table.keys ?? [];
      if (!hidden.length || !keys.length) return table;
      const kept = keys.map((key, index) => (hidden.includes(key) ? -1 : index)).filter((index) => index >= 0);
      return {
        ...table,
        columns: kept.map((index) => table.columns[index] ?? ""),
        keys: kept.map((index) => keys[index] ?? ""),
        shares: kept.map((index) => table.shares[index] ?? 1),
        rows: table.rows.map((row) => kept.map((index) => row[index] ?? "")),
      };
    });
}

// The project's lists as tables (headings in the app's language): its manager
// (one row), team, companies and contracts
function toProjectLists(project: ProjectDetailsInput): ProjectTable[] {
  const col = (key: string) => t(`reportData.columns.${key}`);
  const manager = project.projectManager;
  return [
    {
      key: "manager",
      label: t("reportData.projectTables.manager"),
      columns: MANAGER_FIELDS.map(col),
      keys: [...MANAGER_FIELDS],
      shares: [22, 20, 26, 18, 14],
      rows: manager
        ? [[
            toPlainText(manager.name),
            toPlainText(manager.designation),
            toPlainText(manager.email),
            formatPhone(manager.dialCode, manager.mobileNo),
            toPlainText(manager.country),
          ]].filter((row) => row.some(Boolean))
        : [],
    },
    {
      key: "team",
      label: t("reportData.projectTables.team"),
      columns: ["name", "designation", "email", "phone", "country"].map(col),
      keys: ["name", "designation", "email", "phone", "country"],
      shares: [22, 20, 26, 18, 14],
      rows: (project.projectTeams ?? []).map((m) => [
        toPlainText(m.name),
        toPlainText(m.designation),
        toPlainText(m.email),
        formatPhone(m.dialCode, m.mobileNo),
        toPlainText(m.country),
      ]),
    },
    {
      key: "companies",
      label: t("reportData.projectTables.companies"),
      columns: ["name", "businessTypes", "email", "phone", "country", "website"].map(col),
      keys: ["name", "businessTypes", "email", "phone", "country", "website"],
      shares: [20, 18, 20, 15, 12, 15],
      rows: (project.companies ?? []).map((c) => [
        toPlainText(c.name),
        (c.businessTypes ?? []).map((b) => toPlainText(b.name)).filter(Boolean).join(", "),
        toPlainText(c.email),
        formatPhone(c.dialCode, c.mobileNo),
        toPlainText(c.country),
        toPlainText(c.website),
      ]),
    },
    {
      key: "contracts",
      label: t("reportData.projectTables.contracts"),
      columns: ["contract", "contractNumber", "contractType", "originalSum", "adjustedSum", "startDate", "finishDate"].map(col),
      keys: ["contract", "contractNumber", "contractType", "originalSum", "adjustedSum", "startDate", "finishDate"],
      shares: [20, 9, 8, 17, 17, 14, 15],
      rows: (project.contracts ?? []).map((c) => [
        toPlainText(c.contractName),
        toPlainText(c.contractNumber),
        toPlainText(c.contractType),
        formatAmount(c.originalContractSum),
        formatAmount(c.adjustedContractSum),
        formatProjectDate(c.contractStartDate) ?? "",
        formatProjectDate(c.contractFinishDate) ?? "",
      ]),
    },
  ];
}

const isDynamicAttribute = (key: string): key is `+${string}` => key.startsWith("+");

// The project's user-defined fields (dynamic attributes): each by its name and
// value from dynamicAttr ({ name, code, value }); a project without it gives
// its "+<tenant>_<id>" keys, then named by their value only
function toMoreDetails(project: ProjectDetailsInput): { fields: ProjectField[]; values: Record<string, string> } {
  const fields: ProjectField[] = [];
  const values: Record<string, string> = {};
  const add = (key: string, label: string, value: unknown) => {
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return;
    const text = typeof value === "boolean" ? t(value ? "dataTable.yes" : "dataTable.no") : toPlainText(value);
    if (!text) return;
    fields.push({ key, label: label || text, type: "text" });
    values[key] = text;
  };
  if (Array.isArray(project.dynamicAttr)) {
    project.dynamicAttr.forEach((attr, i) => add(`more.${attr?.code ?? i}`, attr?.name?.trim() ?? "", attr?.value));
  } else {
    Object.keys(project)
      .filter(isDynamicAttribute)
      .forEach((key) => add(`more.${key}`, "", project[key]));
  }
  return { fields, values };
}

// A project's details for Report Data, under the key it is known by. Labels
// are built on each call, so they follow the app's language
export function toProjectDetails(project: ProjectDetailsInput, key = project.id): ProjectDetails {
  const values: Record<string, string | null> = {
    name: textOrNull(project.projectTitle),
    code: textOrNull(project.projectId),
    status: project.status ? toStatusLabel(project.status) : null,
    manager: textOrNull(project.projectManager?.name),
    startDate: formatProjectDate(project.startDate),
    finishDate: formatProjectDate(project.finishDate),
    description: richTextOrNull(project.description),
    scope: richTextOrNull(project.projectScope),
    milestones: richTextOrNull(project.contractualMilestones),
  };
  const more = toMoreDetails(project);
  return {
    ...toProjectSummary(project),
    id: key,
    fields: DETAIL_FIELDS.map(({ key: field, type }) => ({ key: field, type, label: t(`reportData.fields.${field}`) })),
    values: { ...values, ...more.values },
    dates: { startDate: isoDayOrNull(project.startDate), finishDate: isoDayOrNull(project.finishDate) },
    location: toProjectLocation(project),
    tables: toProjectLists(project),
    moreDetails: more.fields,
  };
}
