// A template's data regions and the Jmix band each of its tables reads.
// One plan for both sides, so they always agree:
// - the save sends `regions` (PUT /v2/reports/{id}/edit); the server builds
//   one band per region (ReportWizardApiService.replaceRegions)
// - the JRXML writer points each table at its region's band
//   ($P{REPORTING}.dataset("Contracts4"), utils/jrxml/tableXml.ts)
// A band's name has the region's number in it, so the regions are always in
// the same order: the project record first, then the collections by path.
// No browser or Vue code here.

import { Entity } from "@/enums/entityName";
import {
  COLLECTION_ROW_CLASSES,
  LINKED_COLUMN_PATHS,
  PROJECT_COLLECTION_PATHS,
  PROJECT_LIST_COLUMNS,
  PROJECT_ROW_CLASS,
} from "@/constants/reportBandConstants";
import { EMPTY_TEMPLATE_REGION } from "@/constants/reportCatalogConstants";
import type { TableColumnBinding, TableDataBinding } from "@/types/dataSource";
import type { BandValueSource } from "@/types/reportBands";
import type { EntityMetadata } from "@/types/entityMetadata";
import type { CreateTemplateRegion } from "@/types/reportCatalog";

// Where a table's rows are on the project record: the record itself (null:
// the manager list, a table of cdp_Project) or one of its collections
interface TableRowsPlace {
  collectionPath: string | null;
  // The Java class of a collection's rows (its band's name)
  rowClass?: string;
}

export interface TemplateRegionPlan {
  regions: CreateTemplateRegion[];
  // The band each table (by its datasetName) reads; a table whose rows the
  // project record has no collection for has none
  bandOf: Map<string, string>;
  // Per region (same order): the band Jmix makes of it and the tables (by
  // datasetName) reading it; shown in the Report Bands tab
  regionBands: { band: string; tables: string[] }[];
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// An attribute the server's entity tree has: user-defined fields ("+code",
// Jmix dynamic attributes) aren't in it (EntityTreeModelBuilder reads the
// entity's own properties only), and the server refuses the whole save with
// "Unknown attribute", so they are never sent
const isTreeAttribute = (path: string) => !path.split(".").some((part) => part.startsWith("+"));

// A user's entity name without its prefix ("cdp_RiskRegister" → "RiskRegister"),
// the class Jmix gives it when the entity has no name of its own
const classOfEntity = (entityName: string) => entityName.replace(/^[^_]*_/, "");

// A list table column's value on one row (PROJECT_LIST_COLUMNS: "phone" =
// dialCode and mobileNo, "businessTypes[].name" joins a list); a column the
// list doesn't know reads its own key
export function listColumnSource(binding: TableDataBinding, column: Pick<TableColumnBinding, "key">): BandValueSource {
  const list = binding.list ? PROJECT_LIST_COLUMNS[binding.list] : undefined;
  return list?.columns[column.key] ?? { path: column.key };
}

// A source's attribute paths on one row ("businessTypes[].name" → "businessTypes.name")
export function sourcePaths(source: BandValueSource): string[] {
  return (source.paths ?? (source.path ? [source.path] : [])).map((path) => path.replace(/\[\]/g, ""));
}

// A data table column's attribute on one row: its key (the entity's
// fieldName), or the linked record's attribute agreed for it
// (LINKED_COLUMN_PATHS: an Issue Register's "category" → "category.name")
export function dataColumnPath(binding: TableDataBinding, key: string): string {
  return (binding.sourceId ? LINKED_COLUMN_PATHS[binding.sourceId]?.[key] : undefined) ?? key;
}

// The attributes a table reads on one row: a list table its columns' paths,
// a data table its columns' (dataColumnPath)
export function tableRowAttributes(binding: TableDataBinding): string[] {
  if (binding.list) return binding.columns.flatMap((column) => sourcePaths(listColumnSource(binding, column)));
  return binding.columns.map((column) => dataColumnPath(binding, column.key)).filter(Boolean);
}

// The collection of the project record holding an entity's rows, as the
// server's entity tree names it (ReportWizard.buildEntityTree on cdp_Project:
// every property, nested up to Jmix's tree depth): the agreed path
// (PROJECT_COLLECTION_PATHS: "procurementRegisters", "contracts.payments"),
// else, for an entity not in that list, a collection of cdp_Project whose rows
// are that entity, or one inside one of its collections, read from
// GET /v2/entities (`collection` + `referenceEntity`)
function entityRowsPlace(entityName: string, entities: EntityMetadata[]): TableRowsPlace | undefined {
  const agreed = PROJECT_COLLECTION_PATHS[entityName];
  if (agreed) return { collectionPath: agreed, rowClass: COLLECTION_ROW_CLASSES[agreed] ?? classOfEntity(entityName) };
  const fieldsOf = (name: string) => entities.find((entity) => entity.entityName === name)?.baseFields ?? [];
  const projectCollections = fieldsOf(Entity.PROJECT).filter((field) => field.collection && field.referenceEntity);
  const direct = projectCollections.find((field) => field.referenceEntity === entityName);
  if (direct) return { collectionPath: direct.fieldName, rowClass: classOfEntity(entityName) };
  for (const outer of projectCollections) {
    const inner = fieldsOf(outer.referenceEntity!).find((field) => field.collection && field.referenceEntity === entityName);
    if (inner) return { collectionPath: `${outer.fieldName}.${inner.fieldName}`, rowClass: classOfEntity(entityName) };
  }
  return undefined;
}

// Where a table's rows are; undefined when the project record has no
// collection for them (the server couldn't take it: "Unknown collection")
function tableRowsPlace(binding: TableDataBinding, entities: EntityMetadata[]): TableRowsPlace | undefined {
  const list = binding.list ? PROJECT_LIST_COLUMNS[binding.list] : undefined;
  if (list) {
    return list.single
      ? { collectionPath: null }
      : { collectionPath: list.path, rowClass: COLLECTION_ROW_CLASSES[list.path] ?? list.path };
  }
  if (!binding.sourceId) return undefined;
  if (binding.sourceId === Entity.PROJECT) return { collectionPath: null };
  return entityRowsPlace(binding.sourceId, entities);
}

// The regions of a template and each table's band:
// - first, the project record itself (tabulated false, collectionPath null):
//   `projectAttributes` (what its linked details read), the manager list's
//   columns ("projectManager.name") and a cdp_Project table's; the default
//   region when there are none, so at least one region is always sent
// - then one tabulated region per table showing a collection, by path (then
//   by the table's dataset name): collectionPath = the project record's
//   collection, attributes = the table's columns relative to one row. Never
//   shared by two tables: Jmix gives a band to one dataset only (its
//   JRBandDataDataSource.subDataSource answers null for a band already read,
//   so a second table on it printed nothing; checked in a fill 2026-12-02)
// Band names as Jmix gives them (ReportRegion.getNameForBand): the row class,
// "s" for a tabulated region, the region's number when there are several.
// Tables of the project record itself (the manager list) all read the
// project's band; only the first of them gets its row (the same Jmix rule)
export function planTemplateRegions(
  projectAttributes: string[],
  bindings: TableDataBinding[],
  entities: EntityMetadata[] = [],
): TemplateRegionPlan {
  const single = projectAttributes.filter(isTreeAttribute);
  const singleTables: string[] = [];
  const collections: { collectionPath: string; rowClass: string; attributes: string[]; table: string }[] = [];
  for (const binding of bindings) {
    const attributes = tableRowAttributes(binding).filter(isTreeAttribute);
    if (!attributes.length) continue;
    const place = tableRowsPlace(binding, entities);
    if (!place) continue;
    if (place.collectionPath === null) {
      const list = binding.list ? PROJECT_LIST_COLUMNS[binding.list] : undefined;
      single.push(...(list ? attributes.map((attribute) => `${list.path}.${attribute}`) : attributes));
      singleTables.push(binding.datasetName);
      continue;
    }
    collections.push({
      collectionPath: place.collectionPath,
      rowClass: place.rowClass ?? "",
      attributes: [...new Set(attributes)],
      table: binding.datasetName,
    });
  }
  const project = [...new Set(single)];
  const ordered = collections.sort((a, b) => compareText(a.collectionPath, b.collectionPath) || compareText(a.table, b.table));
  const regions: CreateTemplateRegion[] = [
    project.length ? { tabulated: false, collectionPath: null, attributes: project } : EMPTY_TEMPLATE_REGION,
    ...ordered.map(({ collectionPath, attributes }) => ({ tabulated: true, collectionPath, attributes })),
  ];
  const number = (index: number) => (regions.length === 1 ? "" : String(index + 1));
  const bandOf = new Map<string, string>();
  for (const table of singleTables) bandOf.set(table, `${PROJECT_ROW_CLASS}${number(0)}`);
  ordered.forEach(({ rowClass, table }, index) => bandOf.set(table, `${rowClass}s${number(index + 1)}`));
  const regionBands = [
    { band: `${PROJECT_ROW_CLASS}${number(0)}`, tables: singleTables },
    ...ordered.map(({ rowClass, table }, index) => ({ band: `${rowClass}s${number(index + 1)}`, tables: [table] })),
  ];
  return { regions, bandOf, regionBands };
}
