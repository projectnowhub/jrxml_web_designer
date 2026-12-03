// A server template's JRXML, read from its Jmix report's templates (their
// content: a Java byte[], so base64 in the REST answer; plain XML is read as
// it is), and written back the same way for a save (base64 of its UTF-8).
// No API calls here.

import { TemplateContentProblem } from "@/enums/templateContentProblem";
import { SHOW_DEVELOPER_TOOLS } from "@/config/appEnvironment";
import { EMPTY_TEMPLATE_REGION, PROJECT_FIELD_PROPERTY } from "@/constants/reportCatalogConstants";
import { planTemplateRegions, type TemplateRegionPlan } from "@/utils/table/templateRegions";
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

// A JRXML's data regions as the save sends them (PUT /v2/reports/{id}/edit
// regions), as the server's ReportWizardApiService.buildRegions reads them
// (SINGLE_ENTITY on cdp_Project): the project record first (the attributes
// its linked details read), then one tabulated region per collection a table
// shows (planTemplateRegions: the same plan the JRXML's tables read their
// bands from, so the band names match)
export function toEditTemplateRegions(jrxml: string, entities: EntityMetadata[] = []): CreateTemplateRegion[] {
  return toEditTemplatePlan(jrxml, entities).regions;
}

// The same, with each region's band and the tables reading it (by
// datasetName, with their names): the Report Bands tab shows it
export function toEditTemplatePlan(
  jrxml: string,
  entities: EntityMetadata[] = [],
): TemplateRegionPlan & { tableNames: Map<string, string> } {
  const root = jrxml.trim() ? new DOMParser().parseFromString(jrxml, "application/xml").documentElement : null;
  if (!root || root.localName !== JASPER_REPORT_ROOT) {
    return {
      regions: [EMPTY_TEMPLATE_REGION],
      bandOf: new Map(),
      regionBands: [{ band: planTemplateRegions([], []).regionBands[0]!.band, tables: [] }],
      tableNames: new Map(),
    };
  }
  const bindings = tableBindings(root);
  const plan = planTemplateRegions(projectFieldNames(root), bindings, entities);
  const tableNames = new Map(bindings.map((binding) => [binding.datasetName, binding.tableName || binding.datasetName]));
  if (SHOW_DEVELOPER_TOOLS) {
    for (const binding of bindings) {
      if (binding.columns.length && !plan.bandOf.has(binding.datasetName)) {
        console.warn(`[Template save] ${binding.sourceId} is no collection of ${Entity.PROJECT}: table "${binding.tableName}" sent without a region`);
      }
    }
  }
  return { ...plan, tableNames };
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
