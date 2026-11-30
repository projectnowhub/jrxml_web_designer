// A server template's JRXML, read from its Jmix report's templates (their
// content: a Java byte[], so base64 in the REST answer; plain XML is read as
// it is), and written back the same way for a save (base64 of its UTF-8).
// No API calls here.

import { TemplateContentProblem } from "@/enums/templateContentProblem";
import { SHOW_DEVELOPER_TOOLS } from "@/config/appEnvironment";
import { EMPTY_TEMPLATE_REGION, PROJECT_FIELD_PROPERTY } from "@/constants/reportCatalogConstants";
import { PROJECT_COLLECTION_PATHS, PROJECT_LIST_COLUMNS } from "@/constants/reportBandConstants";
import { parseBinding, TABLE_BINDING_PROPERTY } from "@/utils/table/dataBinding";
import { Entity } from "@/enums/entityName";
import type { TableDataBinding } from "@/types/dataSource";
import type { EntityMetadata } from "@/types/entityMetadata";
import type { CreateTemplateRegion, TenantReportJmixReport, TenantReportTemplateContent } from "@/types/reportCatalog";

const JASPER_REPORT_TAG = /<jasperReport[\s>]/;
const JASPER_REPORT_ROOT = "jasperReport";

const utf8 = new TextDecoder("utf-8");
const utf8Encoder = new TextEncoder();
// Bytes turned into characters per step (a whole JRXML at once would overflow the call stack)
const BASE64_CHUNK = 0x8000;

// A template's content as text: plain XML as it is, else base64 (UTF-8)
function templateContentText(content: string): string {
  const text = content.trim();
  if (text.startsWith("<")) return text;
  try {
    const bytes = Uint8Array.from(atob(text.replace(/\s+/g, "")), (char) => char.charCodeAt(0));
    return utf8.decode(bytes).trim();
  } catch {
    return "";
  }
}

// A JRXML as the save sends it (PUT /v2/reports/{id}/edit templateContent):
// the base64 of its UTF-8 bytes, as the server stores the template's byte[]
// ("Invalid Base64 template content" otherwise); any language's letters kept
export function toTemplateContentBase64(jrxml: string): string {
  const bytes = utf8Encoder.encode(jrxml);
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK));
  }
  return btoa(binary);
}

// The main dataset's <field>s marked PROJECT_FIELD_PROPERTY: the project
// attributes linked details read ("projectTitle", "+BANK_NAME"), in order
function projectFieldNames(root: Element): string[] {
  return Array.from(root.children)
    .filter((child) => child.localName === "field")
    .filter((field) => Array.from(field.children).some((p) => p.localName === "property" && p.getAttribute("name") === PROJECT_FIELD_PROPERTY))
    .map((field) => field.getAttribute("name") ?? "")
    .filter(Boolean);
}

// The setup of every data table in the JRXML (its com.cdp.table.binding property)
function tableBindings(root: Element): TableDataBinding[] {
  return Array.from(root.getElementsByTagNameNS("*", "property"))
    .filter((p) => p.getAttribute("name") === TABLE_BINDING_PROPERTY)
    .map((p) => parseBinding(p.getAttribute("value")))
    .filter((binding): binding is TableDataBinding => !!binding);
}

// A list table's columns as attributes of one row ("phone" = dialCode and
// mobileNo, "businessTypes[].name" = businessTypes.name)
function listRowAttributes(binding: TableDataBinding): string[] {
  const list = binding.list ? PROJECT_LIST_COLUMNS[binding.list] : undefined;
  if (!list) return [];
  return binding.columns.flatMap((column) => {
    const source = list.columns[column.key] ?? { path: column.key };
    return (source.paths ?? (source.path ? [source.path] : [])).map((path) => path.replace(/\[\]/g, ""));
  });
}

// The collection of the project record holding an entity's rows, as the
// server's entity tree names it (ReportWizard.buildEntityTree on cdp_Project:
// every property, nested up to Jmix's tree depth): the agreed path
// (PROJECT_COLLECTION_PATHS: "procurementRegisters", "contracts.payments"),
// else, for an entity not in that list, a collection of cdp_Project whose rows
// are that entity, or one inside one of its collections, read from
// GET /v2/entities (`collection` + `referenceEntity`); undefined when there is
// none, so the server couldn't take it ("Unknown collection")
function tableCollectionPath(entityName: string, entities: EntityMetadata[]): string | undefined {
  const agreed = PROJECT_COLLECTION_PATHS[entityName];
  if (agreed) return agreed;
  const fieldsOf = (name: string) => entities.find((entity) => entity.entityName === name)?.baseFields ?? [];
  const projectCollections = fieldsOf(Entity.PROJECT).filter((field) => field.collection && field.referenceEntity);
  const direct = projectCollections.find((field) => field.referenceEntity === entityName);
  if (direct) return direct.fieldName;
  for (const outer of projectCollections) {
    const inner = fieldsOf(outer.referenceEntity!).find((field) => field.collection && field.referenceEntity === entityName);
    if (inner) return `${outer.fieldName}.${inner.fieldName}`;
  }
  return undefined;
}

// A JRXML's data regions as the save sends them (PUT /v2/reports/{id}/edit
// regions), as the server's ReportWizardApiService.buildRegions reads them
// (SINGLE_ENTITY on cdp_Project):
// - first, the project record itself (tabulated false, collectionPath null):
//   the attributes its linked details read and the manager list's columns
//   ("projectManager.name"); the default region when it has none, so at
//   least one region is always sent (the user's rule)
// - then one tabulated region per collection a table shows, in the order the
//   tables come: collectionPath = the project record's collection and the
//   attributes = the table's columns, relative to one of its rows
//   ("contractNumber"); two tables on one collection are one region.
//   Project lists (team, companies, contracts) have their known paths; a data
//   table of an entity (Procurement, Payment…) its agreed collection
//   (PROJECT_COLLECTION_PATHS), else one found in `entities` (the cached
//   GET /v2/entities); one the project record has no collection for can't be
//   a region and is left out
export function toEditTemplateRegions(jrxml: string, entities: EntityMetadata[] = []): CreateTemplateRegion[] {
  const root = new DOMParser().parseFromString(jrxml, "application/xml").documentElement;
  if (!root) return [EMPTY_TEMPLATE_REGION];
  const single = projectFieldNames(root);
  const collections = new Map<string, string[]>();
  const addRows = (path: string, attributes: string[]) => collections.set(path, [...(collections.get(path) ?? []), ...attributes]);
  for (const binding of tableBindings(root)) {
    const list = binding.list ? PROJECT_LIST_COLUMNS[binding.list] : undefined;
    if (list) {
      const attributes = listRowAttributes(binding);
      if (!attributes.length) continue;
      if (list.single) single.push(...attributes.map((attribute) => `${list.path}.${attribute}`));
      else addRows(list.path, attributes);
      continue;
    }
    const attributes = binding.columns.map((column) => column.key).filter(Boolean);
    if (!binding.sourceId || !attributes.length) continue;
    // A table of the project record itself: its columns are the record's own
    if (binding.sourceId === Entity.PROJECT) {
      single.push(...attributes);
      continue;
    }
    const path = tableCollectionPath(binding.sourceId, entities);
    if (path) addRows(path, attributes);
    else if (SHOW_DEVELOPER_TOOLS) {
      console.warn(`[Template save] ${binding.sourceId} is no collection of ${Entity.PROJECT}: table "${binding.tableName}" sent without a region`);
    }
  }
  const project = [...new Set(single)];
  return [
    project.length ? { tabulated: false, collectionPath: null, attributes: project } : EMPTY_TEMPLATE_REGION,
    ...[...collections].map(([collectionPath, attributes]) => ({ tabulated: true, collectionPath, attributes: [...new Set(attributes)] })),
  ];
}

// Well-formed XML whose root is <jasperReport>
function isWellFormedJrxml(text: string): boolean {
  const doc = new DOMParser().parseFromString(text, "text/xml");
  return !doc.getElementsByTagName("parsererror").length && doc.documentElement?.localName === JASPER_REPORT_ROOT;
}

// The JRXML of a tenant report's Jmix report, always from its templates'
// content (the fetch plan TENANT_REPORT_FETCH_PLAN reads them): the report's
// default template first, else the first template holding a JRXML. When none
// can be opened, jrxml is "" and `problem` says why (the designer opens an
// empty layout with a warning)
export function readReportTemplatesJrxml(report: TenantReportJmixReport | undefined): TenantReportTemplateContent {
  const templates = (report?.templates ?? []).filter((template) => template.content?.trim());
  if (!templates.length) return { jrxml: "", templateName: "", problem: TemplateContentProblem.noContent };
  const defaultId = report?.defaultTemplate?.id;
  const ordered = [
    ...templates.filter((template) => template.id === defaultId),
    ...templates.filter((template) => template.id !== defaultId),
  ];
  const texts = ordered.map((template) => ({ template, text: templateContentText(template.content!) }));
  // Developers (localhost and the dev server): each template's content as
  // the JRXML text it was decoded to (base64 → UTF-8), in the console
  if (SHOW_DEVELOPER_TOOLS) {
    texts.forEach(({ template, text }) => {
      console.groupCollapsed(`[Template content] ${template.name || template.code || template.id} (${text.length} characters)`);
      console.log(text);
      console.groupEnd();
    });
  }
  const jrxmls = texts.filter(({ text }) => JASPER_REPORT_TAG.test(text));
  if (!jrxmls.length) return { jrxml: "", templateName: "", problem: TemplateContentProblem.notJrxml };
  const good = jrxmls.find(({ text }) => isWellFormedJrxml(text));
  if (!good) return { jrxml: "", templateName: "", problem: TemplateContentProblem.badJrxml };
  return { jrxml: good.text, templateName: good.template.name || good.template.code || "" };
}
