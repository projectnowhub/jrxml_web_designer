// Report band constants: the names the designer and the report server agree
// on for a template stored as a Jmix report (types/reportBands.ts,
// types/jmixReport.ts, docs/REPORT_ENGINE.md).

import { Entity } from "@/enums/entityName";
import type { ProjectListKey } from "@/types/dataSource";
import type { BandValueSource } from "@/types/reportBands";

// Dates as Report Data writes them ("Jan 15, 2025")
const LIST_DATE = { format: "date", pattern: "MMM d, yyyy" } as const;
const LIST_PHONE = { paths: ["dialCode", "mobileNo"], separator: " " };

// A list table's rows on the project record: the cdp_Project property
// (`single`: one record, the manager; else a collection, a tabulated region's
// collectionPath) and each column's paths on a row ("businessTypes[].name"
// joins a list). Read by the report bands and the saved template's regions
export const PROJECT_LIST_COLUMNS: Record<ProjectListKey, { path: string; single?: boolean; columns: Record<string, BandValueSource> }> = {
  manager: {
    path: "projectManager",
    single: true,
    columns: { name: { path: "name" }, designation: { path: "designation" }, email: { path: "email" }, phone: LIST_PHONE, country: { path: "country" } },
  },
  team: {
    path: "projectTeams",
    columns: { name: { path: "name" }, designation: { path: "designation" }, email: { path: "email" }, phone: LIST_PHONE, country: { path: "country" } },
  },
  companies: {
    path: "companies",
    columns: {
      name: { path: "name" },
      businessTypes: { path: "businessTypes[].name", separator: ", " },
      email: { path: "email" },
      phone: LIST_PHONE,
      country: { path: "country" },
      website: { path: "website" },
    },
  },
  contracts: {
    path: "contracts",
    columns: {
      contract: { path: "contractName" },
      contractNumber: { path: "contractNumber" },
      contractType: { path: "contractType" },
      originalSum: { path: "originalContractSum", format: "amount", decimals: 2 },
      adjustedSum: { path: "adjustedContractSum", format: "amount", decimals: 2 },
      startDate: { path: "contractStartDate", ...LIST_DATE },
      finishDate: { path: "contractFinishDate", ...LIST_DATE },
    },
  },
};

// Where a data table's rows live on the project record: the cdp_Project
// collection (a tabulated region's collectionPath, as the report server's
// entity tree names it) for each entity a table can show, as agreed with the
// backend (2026-11-30). The region's attributes are the table's columns
// (their GET /v2/entities fieldName), relative to one row
export const PROJECT_COLLECTION_PATHS: Readonly<Partial<Record<string, string>>> = {
  [Entity.CONTRACT]: "contracts",
  [Entity.QUALITY_STANDARD_AUDIT]: "qsheQualityStandardAudits",
  [Entity.PROJECT_AUDIT]: "qsheProjectAudits",
  [Entity.RISK_REGISTER]: "riskRegisters",
  [Entity.INCIDENT_REGISTER]: "sHEIncidentRegisters",
  [Entity.PROCUREMENT_REGISTER]: "procurementRegisters",
  [Entity.COMPLIANCE_REGISTER]: "contractionComplianceRegisters",
  [Entity.EOT_ENTRY]: "eotList",
  [Entity.SAFETY_HEALTH_AUDIT]: "qsheSafetyHealthHousekeepingAudits",
  [Entity.QAQC_REGISTER]: "qaQcRegisters",
  [Entity.ISSUE_REGISTER]: "issueRegisters",
  [Entity.VARIATION_ORDER]: "contracts.variationOrders",
  [Entity.PAYMENT]: "contracts.payments",
  [Entity.FINAL_ACCOUNT]: "contracts.finalAccounts",
};

// The report's run parameters (Jmix input parameter aliases)
export const PROJECT_PARAMETER = "project";
export const REPORT_DATE_PARAMETER = "reportDate";

// The band holding the linked project details, and the prefixes of the others
// (a table's band is named after its dataset, table_xxxxxx)
export const PROJECT_BAND_NAME = "project";
export const CHART_BAND_PREFIX = "chart_";
export const MAP_BAND_PREFIX = "map_";

// The project's fetch plan for the linked details (as Report Data reads it)
export const PROJECT_BAND_FETCH_PLAN = "project-details-fp";

// The Jmix report of a template: code = prefix + the template's id, in this group
export const REPORT_CODE_PREFIX = "cdp-tpl-";
export const REPORT_GROUP_CODE = "CDP_REPORT_STUDIO";
export const REPORT_GROUP_TITLE = "CDP Report Studio";

// The top band every Jmix report has
export const ROOT_BAND_NAME = "Root";

// Every band's data set: the same Groovy line, calling the server's band
// loader with the band's request (stored in the data set's jsonSourceText)
export const BAND_LOADER_SCRIPT = "return applicationContext.getBean('cdp_ReportBandLoader').load(reportQuery, params)";

// The template file: the JRXML, filled by the server's custom template class
// (Jmix's own Jasper formatter would repeat the pages once per data row)
export const REPORT_TEMPLATE_CODE = "DEFAULT";
export const CUSTOM_TEMPLATE_CLASS = "com.ipectechnologies.cdpreportaddon.report.CdpJasperReport";
