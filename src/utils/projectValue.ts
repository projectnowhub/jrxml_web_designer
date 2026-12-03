// A project detail linked to the project's field: a Text element that shows
// a project's value (name, status, a user-defined field…), so the same
// template prints the right value for whichever project it is run for. The
// link is kept as JSON in the `com.cdp.projectValue` property: which detail
// (its Report Data key), its label, and in the designer the sample project's
// value (a template has no project; so the canvas and undo agree,
// syncProjectValues refreshes it).
//
// In the JRXML the text reads the project record's attribute: `$F{projectTitle}`,
// `$F{projectManager.name}`, `$F{+BANK_NAME}` (a user-defined field), each a
// main-dataset <field> named after its cdp_Project path and marked
// `com.cdp.projectField`. No value is written: the template's Jmix report
// (SINGLE_ENTITY on cdp_Project) loads those paths for the project it runs
// for (the edit request's `regions`, toEditTemplateRegions) and its band row
// fills the fields. The property in the JRXML holds only key, label, long and
// the date look (linkForJrxml); the designer reads the values from the
// sample project (syncProjectValues). "Type my own text instead" turns it into plain
// text (unlinkProjectValue).

import i18n from "@/i18n";
import type { Band, DesignElement, FrameElement, TextFieldElement } from "@/types";
import type { ProjectDetails, ProjectField } from "@/types/dataSource";
import { PROJECT_STATUS } from "@/types/entities";
import { javaString } from "./jrxml/javaString";
import { dayFormatPattern, formatIsoDay } from "./dateElement";
import { cellExpression } from "./table/dataTable";

export const PROJECT_VALUE_PROPERTY = "com.cdp.projectValue";
// The designer's own parameter names before details became fields: never read back
const OLD_PROJECT_PARAM_PREFIX = "cdp_";
export const isOldProjectParameter = (name: string | null | undefined) => !!name?.startsWith(OLD_PROJECT_PARAM_PREFIX);

export interface ProjectValueLink {
  // Report Data's key: name, code, status, manager, startDate, finishDate,
  // description, scope, milestones, more.<code>, location.<field>
  key: string;
  // The detail's name as Report Data showed it ("Status", "BANK NAME")
  label: string;
  // The sample project's value (designer only); null when it has none
  value: string | null;
  // Long texts (introductions, scope) grow downwards
  long?: boolean;
  // A date (start / finish), like the Date element: its look (a DAY_FORMATS
  // id; none = PROJECT_DATE_FORMAT) and words printed before it
  format?: string;
  before?: string;
}

type WithProperties = { type?: string; properties?: Array<{ name?: string; value?: string }> };

const PROJECT_KEYS = ["name", "code", "status", "manager", "startDate", "finishDate", "description", "scope", "milestones"];

// The project's dates: shown in a look the user picks, like the Date element
const PROJECT_DATE_KEYS = ["startDate", "finishDate"];
export const isProjectDateKey = (key: string) => PROJECT_DATE_KEYS.includes(key);
// The look a linked date starts with ("22 May 2026")
export const PROJECT_DATE_FORMAT = "dayShortMonthYear";

// How a detail's attribute is printed: as it is (trimmed), any value (a
// user-defined field: yes / no in words), HTML as plain text, the status's
// words, a day in the text's look, a coordinate (0 = not set)
export type ProjectFieldKind = "plain" | "value" | "html" | "status" | "date" | "coordinate";

export interface ProjectFieldSource {
  // The cdp_Project attribute path, as Jmix reads it ("projectManager.name",
  // "+BANK_NAME" for a user-defined field): the JRXML field's name and the
  // template region's attribute
  path: string;
  kind: ProjectFieldKind;
}

// Where each detail is on the project record (the CDP Project entity)
export function projectFieldSource(key: string): ProjectFieldSource | null {
  switch (key) {
    case "name":
      return { path: "projectTitle", kind: "plain" };
    case "code":
      return { path: "projectId", kind: "plain" };
    case "status":
      return { path: "status", kind: "status" };
    case "manager":
      return { path: "projectManager.name", kind: "plain" };
    case "startDate":
    case "finishDate":
      return { path: key, kind: "date" };
    case "description":
      return { path: "description", kind: "html" };
    case "scope":
      return { path: "projectScope", kind: "html" };
    case "milestones":
      return { path: "contractualMilestones", kind: "html" };
    case "location.address":
      return { path: "projectLocation", kind: "plain" };
    case "location.latitude":
    case "location.longitude":
      return { path: key.slice(9), kind: "coordinate" };
  }
  if (/^location\.\w+$/.test(key)) return { path: key.slice(9), kind: "plain" };
  // A user-defined field (Jmix dynamic attribute): "+" and its code
  const code = /^more\.(\+?[A-Za-z_][\w.-]*)$/.exec(key)?.[1];
  if (code) return { path: code.startsWith("+") ? code : `+${code}`, kind: "value" };
  return null;
}

// The status as the CDP app shows it, by stored value ("ON_HOLD" → "On Hold")
export function projectStatusLabels(): Record<string, string> {
  const t = i18n.global.t;
  return Object.fromEntries(Object.values(PROJECT_STATUS).map((s) => [s, t(`reportData.projectStatus.${s.toLowerCase()}`)]));
}

const yesNoWords = () => ({ yes: i18n.global.t("dataTable.yes"), no: i18n.global.t("dataTable.no") });

// A day in a Java pattern: a java.time value, a java.util / java.sql Date or
// an ISO text ("2025-01-15…"); any other text as it is
function dayExpression(field: string, pattern: string): string {
  const day =
    `(${field} instanceof java.time.temporal.TemporalAccessor ? (java.time.temporal.TemporalAccessor) ${field} : ` +
    `${field} instanceof java.util.Date ? new java.sql.Date(((java.util.Date) ${field}).getTime()).toLocalDate() : ` +
    `java.time.LocalDate.parse(String.valueOf(${field}).substring(0, 10)))`;
  const isDay =
    `${field} instanceof java.time.temporal.TemporalAccessor || ${field} instanceof java.util.Date || ` +
    `String.valueOf(${field}).matches(${javaString("\\d{4}-\\d{2}-\\d{2}.*")})`;
  return (
    `${field} == null ? null : (${isDay} ? java.time.format.DateTimeFormatter.ofPattern(${javaString(pattern)}, ` +
    `java.util.Locale.ENGLISH).format(${day}) : String.valueOf(${field}))`
  );
}

// What a linked text prints, read from its field (null when the project has none)
function fieldExpression(source: ProjectFieldSource, link: ProjectValueLink): string {
  const f = `$F{${source.path}}`;
  const text = `String.valueOf(${f}).trim()`;
  switch (source.kind) {
    case "html":
      return cellExpression({ key: source.path, type: "text" }, yesNoWords());
    case "status": {
      const choices = Object.entries(projectStatusLabels()).map(([value, label]) => ({ value, label }));
      return cellExpression({ key: source.path, type: "text", choices }, yesNoWords());
    }
    case "value": {
      const { yes, no } = yesNoWords();
      return `${f} == null ? null : (${f} instanceof Boolean ? (((Boolean) ${f}).booleanValue() ? ${javaString(yes)} : ${javaString(no)}) : ${text})`;
    }
    case "date":
      return dayExpression(f, dayFormatPattern(link.format ?? PROJECT_DATE_FORMAT));
    case "coordinate":
      return `${f} == null || ${text}.matches(${javaString("-?0*(\\.0*)?")}) ? null : ${text}`;
    default:
      return `${f} == null ? null : ${text}`;
  }
}

// The expression of a linked text: its field, with the words before it
// (nothing at all when the project has no value). A detail the designer
// can't place on the record prints nothing
function linkExpression(link: ProjectValueLink): string {
  const source = projectFieldSource(link.key);
  if (!source) return "null";
  const value = `(${fieldExpression(source, link)})`;
  const before = link.before?.trim();
  return before ? `(${value} == null ? null : ${javaString(`${before} `)} + ${value})` : value;
}

// What a linked text shows: the words before it and the value (null when none)
// What the canvas shows for a linked detail: its field name in « » (like a
// mail-merge field: a template has no project, the report fills it in), after
// the words before a date
export const fieldMark = (label: string) => `«${label}»`;
export function linkShownText(link: ProjectValueLink): string {
  const shown = link.value || fieldMark(link.label);
  const before = link.before?.trim();
  return before ? `${before} ${shown}` : shown;
}

// Whether a detail can be linked (a text detail; not the logo, nor the whole place)
export const isLinkableField = (field: ProjectField) =>
  field.type === "text" || field.type === "longText"
    ? PROJECT_KEYS.includes(field.key) || /^(more|location)\.[^.]+$/.test(field.key)
    : false;

// A detail's value in a project's details (null when it has none); a date in
// the given look (`format`, a DAY_FORMATS id)
export function projectValueOf(details: ProjectDetails | null | undefined, key: string, format?: string): string | null {
  if (!details) return null;
  const day = isProjectDateKey(key) ? details.dates?.[key] : null;
  if (day) return formatIsoDay(day, format ?? PROJECT_DATE_FORMAT);
  let value: string | number | null | undefined;
  if (key.startsWith("location.")) value = details.location?.[key.slice(9) as keyof NonNullable<ProjectDetails["location"]>];
  else value = details.values[key];
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  // A coordinate of 0 means "not set" (as Report Data shows it)
  if ((key === "location.latitude" || key === "location.longitude") && Number(text) === 0) return null;
  return text || null;
}

export function isProjectValue(element: unknown): boolean {
  const el = element as WithProperties | undefined;
  return el?.type === "textField" && !!el.properties?.some((p) => p?.name === PROJECT_VALUE_PROPERTY);
}

export function getProjectValueLink(element: WithProperties): ProjectValueLink | null {
  const raw = element.properties?.find((p) => p?.name === PROJECT_VALUE_PROPERTY)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ProjectValueLink>;
    if (typeof v.key !== "string" || !v.key) return null;
    return {
      key: v.key,
      label: typeof v.label === "string" ? v.label : v.key,
      value: typeof v.value === "string" ? v.value : null,
      ...(v.long ? { long: true } : {}),
      ...(typeof v.format === "string" && v.format ? { format: v.format } : {}),
      ...(typeof v.before === "string" && v.before.trim() ? { before: v.before } : {}),
    };
  } catch {
    return null;
  }
}

// Write a link to a text element: its property and expression. Changes the
// element in place (the caller records the undo step).
export function setProjectValueLink(element: TextFieldElement, link: ProjectValueLink): void {
  const others = (element.properties ?? []).filter((p) => p?.name !== PROJECT_VALUE_PROPERTY);
  element.properties = [...others, { name: PROJECT_VALUE_PROPERTY, value: JSON.stringify(link) }];
  element.expression = linkExpression(link);
  // Plain text: a "<" or "&" in a project's value prints as written
  element.markup = "none";
  element.isBlankWhenNull = true;
  if (link.long) element.textAdjust = "StretchHeight";
}

// A dropped detail: the text shows the project's value and follows the project
export function linkProjectValue(element: TextFieldElement, field: ProjectField, value: string | null): void {
  setProjectValueLink(element, {
    key: field.key,
    label: field.label,
    value: value?.trim() ? value.trim() : null,
    ...(field.type === "longText" ? { long: true } : {}),
  });
}

// The element's properties as written to the JRXML: a link without its value
// (the report server fills it in from the project when the report runs)
export function linkForJrxml<T extends { name?: string; value?: string }>(properties: T[]): T[] {
  return properties.map((p) => {
    if (p?.name !== PROJECT_VALUE_PROPERTY || !p.value) return p;
    const link = getProjectValueLink({ properties: [p] });
    if (!link) return p;
    const { value: _value, ...written } = link;
    return { ...p, value: JSON.stringify(written) };
  });
}

// On import: rebuild the expression from the stored link
export function restoreProjectValue(element: DesignElement): boolean {
  const link = isProjectValue(element) ? getProjectValueLink(element as WithProperties) : null;
  if (!link) return false;
  setProjectValueLink(element as TextFieldElement, link);
  return true;
}

// "Type my own text instead": plain text, starting with the field's name
// (and the words before a date) to type over
export function unlinkProjectValue(element: TextFieldElement): void {
  const link = getProjectValueLink(element);
  element.properties = (element.properties ?? []).filter((p) => p?.name !== PROJECT_VALUE_PROPERTY);
  if (element.properties.length === 0) delete element.properties;
  const words = link ? [link.before?.trim(), link.value || link.label].filter(Boolean).join(" ") : "";
  element.expression = `"${words.replace(/\r\n|\r|\n/g, "\\n")}"`;
  element.markup = "none";
}

// Every linked text of the report, boxes' contents included
export function* projectValueElements(bands: Band[]): Generator<TextFieldElement> {
  for (const band of bands) {
    for (const element of band.elements ?? []) {
      if (isProjectValue(element)) yield element as TextFieldElement;
      if (element.type === "frame") {
        for (const child of (element as FrameElement).elements ?? []) {
          if (isProjectValue(child)) yield child as TextFieldElement;
        }
      }
    }
  }
}

// The sample project's values into the linked texts. Returns whether
// anything changed.
export function syncProjectValues(bands: Band[], details: ProjectDetails | null | undefined): boolean {
  if (!details) return false;
  let changed = false;
  for (const element of projectValueElements(bands)) {
    const link = getProjectValueLink(element);
    if (!link) continue;
    const value = projectValueOf(details, link.key, link.format);
    if (value !== link.value || element.expression !== linkExpression(link)) {
      setProjectValueLink(element, { ...link, value });
      changed = true;
    }
  }
  return changed;
}

// The project attributes the linked texts read, in order of first use: the
// JRXML's project <field>s and the template region's attributes
export function projectFieldSources(bands: Band[]): ProjectFieldSource[] {
  const seen = new Map<string, ProjectFieldSource>();
  for (const element of projectValueElements(bands)) {
    const link = getProjectValueLink(element);
    const source = link ? projectFieldSource(link.key) : null;
    if (source && !seen.has(source.path)) seen.set(source.path, source);
  }
  return [...seen.values()];
}
