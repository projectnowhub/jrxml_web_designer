// The project's fields as the designer offers them: every detail, place field
// and list (with its columns), and no values. A template has no project:
// every CDP project has the same fields, the canvas shows a linked detail as
// its field name («Project Name», linkShownText) and a list table as one row
// of its columns' names, and the report fills them in from the project chosen
// in Preview PDF. Built by the same mapper as a real project's details, once
// per language.

import i18n from "@/i18n";
import { toProjectDetails } from "@/services/helpers/projectMappers";
import type { ProjectDetails } from "@/types/dataSource";

let built: { locale: string; details: ProjectDetails } | null = null;

export function projectFieldCatalog(): ProjectDetails {
  const locale = String(i18n.global.locale.value);
  if (built?.locale !== locale) built = { locale, details: toProjectDetails({ id: "" }) };
  return built.details;
}
