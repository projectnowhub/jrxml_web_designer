// Report band constants: the names the designer and the report server agree
// on for a template's data (the regions the save sends, the band each table
// reads: utils/table/templateRegions.ts).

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

// The Java class of the project record and of each collection's rows, as the
// report server's entity tree names them (Jmix EntityTreeNode.entityClassName).
// Jmix names a region's band after it (ReportRegion.getNameForBand): the class
// + "s" for a tabulated region + the region's number (none when the report has
// only one region), e.g. "Project1", "EOTs2", "Contracts4". A table's JRXML
// reads its rows from that band ($P{REPORTING}.dataset("Contracts4")), so these
// must be the server's real class names. Confirmed by the backend's sample
// (2026-12-02): Project, EOT, QaQcRegister, Contract, Payment; the others are
// the entity name without "cdp_" until the backend confirms them
export const PROJECT_ROW_CLASS = "Project";
export const COLLECTION_ROW_CLASSES: Readonly<Record<string, string>> = {
  contracts: "Contract",
  eotList: "EOT",
  qaQcRegisters: "QaQcRegister",
  "contracts.payments": "Payment",
  "contracts.variationOrders": "VariationOrder",
  "contracts.finalAccounts": "FinalAccount",
  qsheQualityStandardAudits: "QsheQualityStandardAudit",
  qsheProjectAudits: "QsheProjectAudit",
  riskRegisters: "RiskRegister",
  sHEIncidentRegisters: "SHEIncidentRegister",
  procurementRegisters: "ProcurementRegister",
  contractionComplianceRegisters: "ContractionComplianceRegister",
  qsheSafetyHealthHousekeepingAudits: "QsheSafetyHealthHousekeepingAudit",
  issueRegisters: "IssueRegister",
  projectTeams: "ProjectTeam",
  companies: "Company",
};

// The main dataset of a template's JRXML: Jmix's Jasper formatter puts every
// band's rows into it (the project row and every table's rows), so only the
// project row is printed (its title is always loaded, see EMPTY_TEMPLATE_REGION)
// (the backend's corrected format, 2026-12-02)
export const PROJECT_ROW_FILTER = "$F{projectTitle} != null || $F{projectId} != null";
// The project attributes that filter reads, always declared in the JRXML (so
// always loaded by the save's first region), by their Report Data key
export const PROJECT_ROW_FILTER_FIELDS: Readonly<Record<string, string>> = {
  projectTitle: "name",
  projectId: "code",
};

// Columns linking to another record (ENTITY fields) read as one of that
// record's attributes in the report, by entity and column key (2026-12-02,
// agreed with the backend): the region's attribute, the table's field and its
// cell use the path. Other linked columns are still sent as they are
export const LINKED_COLUMN_PATHS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  [Entity.ISSUE_REGISTER]: { category: "category.name", issueOwner: "issueOwner.name" },
};
