// The table sources, their columns and filter choices, and table rows,
// through TanStack Query. Rows are asked with a project id, or "" for every
// project's (the designer's sample rows: a template has no project; only
// Preview PDF's side panel asks for the chosen project's). Components use the options with useQuery /
// useQueries; the setup popups, the AI assistant and printing use the fetch
// functions, which read the same cache. The tables and their columns are the
// CDP entities (GET /v2/entities, services/reportDataService.ts): one list, fetched
// once and shared by every project and every table.

import { queryOptions } from "@tanstack/vue-query";
import { reportDataApi } from "@/services/reportDataService";
import { toSourceFacets, toSourceSchema, toSourceSummary } from "@/services/helpers/entityMappers";
import { HIDDEN_TABLE_ENTITIES } from "@/constants/reportDataConstants";
import { buildTableTotalRequests, totalColumns } from "@/services/helpers/tableTotalHelpers";
import type {
  AggregateRequest,
  DataQuery,
  DataQueryResult,
  DataRow,
  DataSourceSchema,
  DataSourceSummary,
  SourceFacets,
  TableDataBinding,
  TableTotals,
} from "@/types/dataSource";
import type { EntityMetadata } from "@/types/entityMetadata";
import { PROJECT_LIST_KEYS } from "@/constants/reportDataConstants";
import { projectFieldCatalog } from "@/utils/projectFieldCatalog";
import { fieldMark } from "@/utils/projectValue";
import { getProject } from "./projectQueries";
import { DATA_STALE_TIME, queryClient } from "./queryClient";
import { chartKeys, dataSourceKeys, projectKeys } from "./queryKeys";

// Every entity with its fields
export const entitiesQuery = () =>
  queryOptions({
    queryKey: dataSourceKeys.entities(),
    queryFn: () => reportDataApi.getEntities(),
    staleTime: DATA_STALE_TIME,
  });

const schemaFrom = (entities: EntityMetadata[], sourceId: string): DataSourceSchema | undefined => {
  const entity = entities.find((e) => e.entityName === sourceId);
  return entity ? toSourceSchema(entity) : undefined;
};

// The same request (columns, filters, sort) with more rows, or all of them,
// answered or on its way: its first rows are this one's answer, so asking for
// fewer never calls the backend again (the setup popup's preview asks for
// 500, the canvas then for 5)
const coversLimit = (other: number | undefined, limit: number | undefined) =>
  limit !== undefined && (other === undefined || other > limit);

function largerRowsRequest(projectId: string, sourceId: string, query: DataQuery, answeredOnly: boolean) {
  const { limit, ...rest } = query;
  const wanted = JSON.stringify(rest);
  for (const cached of queryClient.getQueryCache().findAll({ queryKey: dataSourceKeys.rowsOf(projectId, sourceId) })) {
    const other = cached.queryKey[cached.queryKey.length - 1] as DataQuery | undefined;
    if (!other || !coversLimit(other.limit, limit)) continue;
    const { limit: _otherLimit, ...otherRest } = other;
    if (JSON.stringify(otherRest) !== wanted) continue;
    const data = cached.state.data as DataQueryResult | undefined;
    if (data || (!answeredOnly && cached.state.fetchStatus === "fetching")) {
      return { query: other, data, updatedAt: cached.state.dataUpdatedAt };
    }
  }
  return undefined;
}

const firstRows = (data: DataQueryResult, limit: number | undefined): DataQueryResult =>
  limit === undefined ? data : { ...data, rows: data.rows.slice(0, limit) };

// A project list (team, companies, contracts) instead of a backend table
export const isProjectListSource = (sourceId: string) => PROJECT_LIST_KEYS.includes(sourceId);

// A project list's rows, from the project record (no request of their own),
// keyed by the asked columns; empty cells are null. The designer ("": a
// template has no project) gets one row of the columns' names, «Name»…, as
// a mail-merge row
async function projectListRows(projectId: string, sourceId: string, query: DataQuery): Promise<DataQueryResult> {
  if (!projectId) {
    const list = projectFieldCatalog().tables?.find((t) => t.key === sourceId);
    const names = list?.keys ?? [];
    const row: DataRow = Object.fromEntries(
      query.columns.map((column) => [column, fieldMark(list?.columns[names.indexOf(column)] || column)]),
    );
    return { rows: [row], totalCount: 1 };
  }
  const table = (await getProject(projectId)).tables?.find((t) => t.key === sourceId);
  const keys = table?.keys ?? [];
  const all: DataRow[] = (table?.rows ?? []).map((row) =>
    Object.fromEntries(query.columns.map((column) => [column, row[keys.indexOf(column)] || null])),
  );
  const offset = query.offset ?? 0;
  return { rows: all.slice(offset, query.limit === undefined ? undefined : offset + query.limit), totalCount: all.length };
}

// Rows for one request; tables asking the same share the answer
export function rowsQuery(projectId: string, sourceId: string, query: DataQuery) {
  const answered = () => largerRowsRequest(projectId, sourceId, query, true);
  return queryOptions({
    queryKey: dataSourceKeys.rows(projectId, sourceId, query),
    queryFn: async (): Promise<DataQueryResult> => {
      const larger = largerRowsRequest(projectId, sourceId, query, false);
      if (larger) {
        const data = await queryClient.fetchQuery(rowsQuery(projectId, sourceId, larger.query));
        return firstRows(data, query.limit);
      }
      if (isProjectListSource(sourceId)) return projectListRows(projectId, sourceId, query);
      return reportDataApi.getTableRows(projectId, sourceId, query);
    },
    staleTime: DATA_STALE_TIME,
    initialData: () => {
      const found = answered();
      return found?.data ? firstRows(found.data, query.limit) : undefined;
    },
    initialDataUpdatedAt: () => answered()?.updatedAt,
  });
}

// One total of a data table's totals row, over every matching row of a
// project, by the backend (as the PDF adds up every row): Preview PDF's side
// panel only (the canvas names the function: a template has no project). The analytics endpoint takes one
// measure per request (as the CDP app's AggregateRequest), so each total
// column is its own request, cached on its own: changing one column's total
// asks only for that one
export const tableTotalQuery = (projectId: string, sourceId: string, request: AggregateRequest) =>
  queryOptions({
    queryKey: dataSourceKeys.total(projectId, sourceId, request),
    queryFn: async (): Promise<number | null> =>
      (await reportDataApi.postChartAggregate(request)).totalValue ?? null,
    staleTime: DATA_STALE_TIME,
  });

// A table's total columns, each with its request for a project
export function tableTotalRequests(binding: TableDataBinding, projectId: string) {
  const requests = buildTableTotalRequests(binding, projectId);
  return totalColumns(binding).map((column, i) => ({ column, request: requests[i]! }));
}

// The tables offered to the user (Report Data, the setup popups, the AI):
// every entity but the ones hidden in this version (HIDDEN_TABLE_ENTITIES)
export const offeredTables = (entities: EntityMetadata[]): DataSourceSummary[] =>
  entities.filter((e) => !HIDDEN_TABLE_ENTITIES.includes(e.entityName)).map(toSourceSummary);

// ---- Outside components (same cache) ---------------------------------------

// The tables (every project has the same ones; the project only decides
// which rows they hold), and one table's columns
export const fetchSources = async () => offeredTables(await queryClient.fetchQuery(entitiesQuery()));
// Every entity with its fields, as the backend answers them (the project
// record included): a template save reads which collections cdp_Project has
export const fetchEntityMetadata = () => queryClient.fetchQuery(entitiesQuery());
// The entities as already read (Report Data reads them when the designer
// opens), for code that can't wait: the JRXML writer's region plan; [] before
export const cachedEntityMetadata = (): EntityMetadata[] => queryClient.getQueryData(entitiesQuery().queryKey) ?? [];
export async function fetchSchema(sourceId: string): Promise<DataSourceSchema> {
  const schema = schemaFrom(await queryClient.fetchQuery(entitiesQuery()), sourceId);
  if (!schema) throw new Error(`Unknown data source: ${sourceId}`);
  return schema;
}
// How each column of a table is filtered (from its fields, as the CDP app does)
export async function fetchFacets(sourceId: string): Promise<SourceFacets> {
  const entity = (await queryClient.fetchQuery(entitiesQuery())).find((e) => e.entityName === sourceId);
  return entity ? toSourceFacets(entity) : {};
}
export const fetchRows = (projectId: string, sourceId: string, query: DataQuery) =>
  queryClient.fetchQuery(rowsQuery(projectId, sourceId, query));
// A table's totals row for a project ({} when it has none)
export async function fetchTableTotals(binding: TableDataBinding, projectId: string): Promise<TableTotals> {
  const totals = await Promise.all(
    tableTotalRequests(binding, projectId).map(async ({ column, request }) => [
      column.key,
      await queryClient.fetchQuery(tableTotalQuery(projectId, binding.sourceId, request)),
    ]),
  );
  return Object.fromEntries(totals);
}

// Report Data's refresh button: projects, sources, columns, rows and chart
// numbers all count as stale; what is on screen is fetched again now, the
// rest the next time it is asked for
export function refreshReportData(): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: projectKeys.all }),
    queryClient.invalidateQueries({ queryKey: dataSourceKeys.all }),
    queryClient.invalidateQueries({ queryKey: chartKeys.all }),
  ]).then(() => undefined);
}
