// Report catalogue constants: the Templates page (the report server's Report
// Definitions) and the Reports page (Jmix reports).

import type { CreateTemplateRegion, CreateTemplateRequest, TemplateReportSetup } from "@/types/reportCatalog";

// Templates asked for at a time by File → Open (the request's limit)
export const REPORT_DEFINITION_PAGE_SIZE = 25;

// The Templates page's lists in Grid view: this many cards at first ("Show
// more" adds as many again; 12 fills rows of 2, 3, 4 or 6 cards)
export const DEFAULT_TEMPLATE_PAGE_SIZE = 12;
// Templates page, Grid and List: templates asked for at a time while scrolling
export const TEMPLATE_SCROLL_PAGE_SIZE = 100;
// A default template (list and file) is read again after a minute at most:
// it can't change from here, but an admin may replace it on the server
export const DEFAULT_TEMPLATE_STALE_TIME = 60_000;
// The fetch plan that reads ONE template to open it: its Jmix report and that
// report's templates (their content = the JRXML). A lighter plan brings no
// content, and every template then opens as an empty layout
export const TENANT_REPORT_FETCH_PLAN = "tenantReport-fetch-plan";
// The fetch plan of the template lists (and searches): the row and its Jmix
// report's name (report.name), without the templates' content (lighter)
export const TENANT_REPORT_LIST_FETCH_PLAN = "tenantReport-list-fp";
// Names read a request when finding a free name for a new template (pages of
// this many until every matching name is read)
export const TEMPLATE_NAME_PAGE_SIZE = 100;
// The top bar's template search: results shown (default and own templates),
// and the pause after typing before it asks
export const TEMPLATE_SEARCH_LIMIT = 100;
// (every key typed restarts the wait, so only a real pause asks), the
// fewest letters it asks for (one letter matches almost everything), and how
// long an answer counts as fresh (the same words typed again ask nothing)
export const TEMPLATE_SEARCH_DELAY_MS = 500;
export const TEMPLATE_SEARCH_MIN_LETTERS = 2;
export const TEMPLATE_SEARCH_STALE_TIME = 30_000;

// What kind of Jmix report a template is, for now: a report on one project,
// an HTML template, PDF output. Sent when it is created and with every save
// (the server's edit rebuilds the report's bands from the regions with them:
// ReportWizardApiService.replaceRegions requires all four with regions)
export const TEMPLATE_REPORT_SETUP: TemplateReportSetup = {
  entityName: "cdp_Project",
  templateFileType: "HTML",
  reportTypeGenerate: "SINGLE_ENTITY",
  outputFileType: "PDF",
};

// What every new template is created with, for now (the Create popup asks only
// for the name and code)
export const CREATE_TEMPLATE_FIXED: Omit<CreateTemplateRequest, "name" | "code"> = {
  ...TEMPLATE_REPORT_SETUP,
  // The report's data: one band with the project's title
  regions: [{ tabulated: false, attributes: ["projectTitle"] }],
};

// The JRXML property marking a main-dataset <field> as a project attribute a
// linked detail reads (its name = the cdp_Project path, its value = how it
// prints); those names are the saved template's region attributes
export const PROJECT_FIELD_PROPERTY = "com.cdp.projectField";
// The default region (the user's rule): the server needs at least one region,
// so a template that links no project detail sends this one (also the
// create's), never an empty list
export const EMPTY_TEMPLATE_REGION: CreateTemplateRegion = { tabulated: false, collectionPath: null, attributes: ["projectTitle"] };

// A template is saved this long after the last change (a burst of changes is
// one request); leaving the template saves at once
export const TEMPLATE_SAVE_DELAY_MS = 3000;
