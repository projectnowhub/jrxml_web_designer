// Report data from the backend: projects, their details (name, logo,
// introduction…) and their table sources, and how a table uses one.
// Rows and values are never stored in the design; they are fetched each time.

import type { Contract, Project, ProjectTeam, Stakeholder } from "./entities";
import type { JmixDynamicAttributeEntry, JmixDynamicAttributes, JmixFilter } from "./jmix";

// A CDP project as the projects list answers it: the Project entity with its
// own fields (dynamic attributes), as "+code" keys and with their names (dynamicAttr)
export type ProjectRecord = Project & JmixDynamicAttributes & { dynamicAttr?: JmixDynamicAttributeEntry[] };

// A team member as the details read one
type ProjectPerson = Pick<ProjectTeam, "name" | "designation" | "email" | "dialCode" | "mobileNo" | "country">;

// What a project's details (Report Data, linked texts, lists, place) are
// built from: the fields of a ProjectRecord they read. A real project is one;
// so is the designer's field catalogue (utils/projectFieldCatalog.ts: the
// fields with no values, a template has no project)
export type ProjectDetailsInput = Pick<Project, "id"> & Partial<Pick<
  Project,
  | "projectId"
  | "projectTitle"
  | "status"
  | "description"
  | "projectScope"
  | "contractualMilestones"
  | "country"
  | "state"
  | "city"
  | "projectLocation"
  | "latitude"
  | "longitude"
  | "startDate"
  | "finishDate"
>> &
  JmixDynamicAttributes & {
    projectManager?: ProjectPerson;
    projectTeams?: ProjectPerson[];
    companies?: (Pick<Stakeholder, "name" | "email" | "dialCode" | "mobileNo" | "country" | "website"> & {
      businessTypes?: { name?: string }[];
    })[];
    contracts?: Pick<
      Contract,
      "contractName" | "contractNumber" | "contractType" | "originalContractSum" | "adjustedContractSum" | "contractStartDate" | "contractFinishDate"
    >[];
    dynamicAttr?: JmixDynamicAttributeEntry[];
  };

// A project the user can pick for a report. A report can use several.
export interface ProjectSummary {
  id: string;
  name: string;
  // Short reference shown next to the name (e.g. "KL-MRT3")
  code: string;
}

// What a project detail holds: text and long text go in Text elements, an
// image (the logo) in an Image element, a location (the whole place, its value
// a ProjectLocation as JSON) in a Location element
export type ProjectFieldType = "text" | "longText" | "image" | "location";

// One detail of a project (name, logo, introduction…)
export interface ProjectField {
  key: string;
  label: string;
  type: ProjectFieldType;
}

// A project with its details. Values are ready to print (dates and amounts
// already formatted); an image's value is its location (URL or stored file).
export interface ProjectDetails extends ProjectSummary {
  fields: ProjectField[];
  values: Record<string, string | null>;
  // The start / finish dates as yyyy-MM-dd, for a linked date shown in the
  // look the user chose (values holds them as Report Data shows them)
  dates?: Record<string, string | null>;
  // Where the project is, as in the CDP project form (Location step)
  location?: ProjectLocation | null;
  // The project's lists (manager, team, companies, contracts),
  // each dragged onto the page as a typed table holding the values
  tables?: ProjectTable[];
  // The values of the project's own fields (dynamic attributes), each dragged
  // as text; their names aren't sent yet, so only the values are shown
  moreDetails?: ProjectField[];
}

// The project's lists Report Data offers (the record's projectManager as one
// row, projectTeams, companies, contracts)
export type ProjectListKey = "manager" | "team" | "companies" | "contracts";
// A project list as a table: heading row + one row per item
export interface ProjectTable {
  key: ProjectListKey;
  label: string;
  columns: string[];
  // A list's column keys, in the columns' order (what a list table's rows are keyed by)
  keys?: string[];
  // Each column's share of the table's width
  shares: number[];
  rows: string[][];
}

// A project's place. Latitude and longitude may come as numbers or text
export interface ProjectLocation {
  country?: string | null;
  state?: string | null;
  city?: string | null;
  postcode?: string | null;
  address?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
}

// A project chosen for the report (kept in the report as `com.cdp.projects`)
export interface ReportProject {
  id: string;
  name: string;
}


// Column types the backend reports; they decide formatting and filter operators
export type DataColumnType = "text" | "number" | "currency" | "date";

// A table source of a project (e.g. Procurement)
export interface DataSourceSummary {
  id: string;
  name: string;
  // How many rows it has, when the backend says (the entities list doesn't)
  rowCount?: number;
  // How many columns it offers
  columnCount?: number;
}

// A column of a source, as the backend describes it
export interface DataColumn {
  key: string;
  label: string;
  type: DataColumnType;
  // A field the tenant added to the entity (its user-defined fields), not one
  // every tenant has (its base fields)
  userDefined?: boolean;
  // A link to another record (an ENTITY field, e.g. a row's Contract): the
  // cell shows that record's name (_instanceName); it can't be filtered or
  // sorted on (Jmix would compare the record's id)
  linked?: boolean;
  // A choice field (ENUM): each stored value with the words it prints as
  // ("PENDING" → "Pending"), as the CDP app shows it
  choices?: ColumnChoice[];
  // A yes / no field (its values print as Yes / No)
  yesNo?: boolean;
}

// One value of a choice field: as stored, and as printed
export interface ColumnChoice {
  value: string;
  label: string;
  // The colour the CDP app's dashboards give this value (a chart's starting colour)
  color?: string;
}

// One field of a CDP dashboard's field list (constants/chartFieldConstants.ts,
// the CDP app's FieldManifestEntry without its label)
export interface ChartFieldRule {
  // Jmix property path ("status", "supplier.name")
  key: string;
  type: "date" | "enum" | "text" | "number" | "boolean";
  // Can group the chart (X-axis / categories, split by, tree map levels)
  groupBy: boolean;
  // Can be added up (Sum / Avg / Min / Max)
  measurable: boolean;
  // Can filter the chart
  filterable: boolean;
}

export interface DataSourceSchema {
  id: string;
  name: string;
  // The CDP entity behind the source (charts ask /v2/analytics/aggregate for
  // it; column keys are its property paths)
  entityName?: string;
  columns: DataColumn[];
}

export type DataRow = Record<string, string | number | null>;

// Filters work like a shop's filter panel, and become the same Jmix
// conditions as the CDP app's buildJmixFilter: tick values of a column with a
// fixed list of values ("in"), type words a text column must contain
// ("contains"), choose Yes or No for a yes / no column ("equals", sent as
// "=" true / false, the CDP app's checkbox), or set a range for a number,
// amount or date ("between", >= / <=, either end optional). Filters on
// different columns must all match; ticked values of one column match any.
export type FilterOperator = "in" | "between" | "contains" | "equals";

// Date ranges that move with today's date, so a report reused next month
// shows next month's data (utils/table/dataBinding.ts periodRange)
export type RelativePeriod = "thisMonth" | "lastMonth" | "thisQuarter" | "thisYear" | "last30Days";

export interface TableFilter {
  column: string;
  // Column name and type for summaries (the column may not be shown)
  label?: string;
  type?: DataColumnType;
  operator: FilterOperator;
  // "in": the ticked values (as stored, e.g. "IN_PROGRESS")
  values?: string[];
  // "in": each ticked value's name as shown ("In Progress"), for the chips
  // (the CDP app's SelectFilterValue.labels)
  labels?: Record<string, string>;
  // "between": lower and upper bound (inclusive); either may be empty.
  // "contains": the words typed; "equals": "true" or "false" (in `value`)
  value?: string;
  value2?: string;
  // "between" on a date column: a moving range instead of value/value2,
  // turned into dates each time data is fetched
  period?: RelativePeriod;
}

export type SortDirection = "asc" | "desc";

export interface TableSort {
  column: string;
  label?: string;
  type?: DataColumnType;
  direction: SortDirection;
}

export type TotalFunction = "sum" | "count" | "avg";

// One column shown in a table
export interface TableColumnBinding {
  key: string;
  // A link to another record: printed as its name, never sorted on (DataColumn.linked)
  linked?: boolean;
  // A choice field: its stored values print as these words (DataColumn.choices)
  choices?: ColumnChoice[];
  // Header text (the user can rename it)
  label: string;
  type: DataColumnType;
  width: number;
  total?: TotalFunction;
  // Text columns can print each value as a barcode (types that hold any text)
  barcode?: "Code128" | "QRCode" | "DataMatrix";
  // How this column's cells look (body rows), over the table style
  look?: TableColumnLook;
}

// How one cell or group of cells in a column looks
export interface TableColumnPartLook {
  fill?: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: "Left" | "Center" | "Right";
  fontSize?: number;
}

// A column's own look; anything left out follows the table style.
// Root properties style the data cells; header and total cells have their own overrides.
export interface TableColumnLook extends TableColumnPartLook {
  header?: TableColumnPartLook;
  total?: TableColumnPartLook;
}

// "Colour the row (or just the cell) when this column's value is…".
// "in": one of the ticked values (text, case-insensitive); "between": from /
// to, either may be empty (numbers, amounts, dates as yyyy-mm-dd); "past" /
// "future": a date before / after the day the report is printed
export interface TableHighlight {
  id: string;
  column: string;
  operator: "in" | "between" | "past" | "future";
  values?: string[];
  from?: string;
  to?: string;
  scope: "row" | "cell";
  fill?: string;
  color?: string;
  bold?: boolean;
}

// Built-in table styles; they can't be changed
// "none": no colours, only thin lines (what Reset style gives a table)
export type TableTheme = "none" | "corporateBlue" | "minimal" | "emerald" | "slate" | "burgundy" | "teal" | "gold" | "violet";

// How a table looks. Built-in styles, saved table styles and one-off
// customisations are all a TableLook.
export interface TableLook {
  headerBackground: string;
  headerText: string;
  headerBold: boolean;
  // Body row colours, 1 to 4, repeating: row 1 the first, row 2 the second...
  rowColors: string[];
  rowText: string;
  totalsBackground: string;
  totalsText: string;
  totalsBold: boolean;
  // grid: lines around every cell; rows: a line under each row; none
  lines: "grid" | "rows" | "none";
  lineColor: string;
  // The stronger line under the header and above the totals
  ruleColor: string;
  fontSize: number;
  // The whole table's text style and alignment per part (a column's own look
  // and a typed cell's own settings come over them; unset: plain, and Left
  // for the heading, by the column's type for rows, Right under a total)
  headerItalic?: boolean;
  headerUnderline?: boolean;
  headerAlign?: TableTextAlign;
  rowBold?: boolean;
  rowItalic?: boolean;
  rowUnderline?: boolean;
  rowAlign?: TableTextAlign;
  totalsItalic?: boolean;
  totalsUnderline?: boolean;
  totalsAlign?: TableTextAlign;
}

export type TableTextAlign = "Left" | "Center" | "Right";

// A look the user saved to reuse on other tables in the report
export interface SavedTableStyle {
  id: string;
  name: string;
  look: TableLook;
}

// What a table shows. Saved as JSON in the table's `com.cdp.table.binding`
// JRXML property, so the backend can fetch the same rows when it runs the report.
export interface TableDataBinding {
  // "Table 1"; the user can rename it
  tableName: string;
  // Unique and stable per table; rows are passed to the report under this name
  datasetName: string;
  // One of the project's own lists (team, companies, contracts): its rows come
  // from the project record, not a backend table (sourceId is the same key);
  // no filters, sort, totals or highlights. No project is stored: the rows
  // are those of the project the report is run for (chosen in Preview PDF)
  list?: ProjectListKey;
  sourceId: string;
  sourceName: string;
  columns: TableColumnBinding[];
  filters: TableFilter[];
  // At most one sort (the source's own order when empty)
  sort: TableSort[];
  showTotals: boolean;
  // The style the table started from: a built-in style or a saved style's id
  theme: string;
  // The table's actual look: a copy of the saved style, or changes made for
  // this table only (customized). Empty for an unchanged built-in style.
  look?: TableLook;
  customized?: boolean;
  // Rows or cells coloured by their values; the first matching rule wins
  highlights?: TableHighlight[];
}

// What the designer asks the backend for
export interface DataQuery {
  columns: string[];
  filters: TableFilter[];
  sort: TableSort[];
  limit?: number;
  // Rows skipped first (a page of the setup popup's grid)
  offset?: number;
}

// A table's totals row: each total column's value over every matching row
// (null: nothing to add up), by column key
export type TableTotals = Record<string, number | null>;

export interface DataQueryResult {
  rows: DataRow[];
  // Rows matching the filters, before the limit
  totalCount: number;
}

// How a column is filtered, as the CDP app decides it from the field's type
// (fieldManifest toFilterSpec): a fixed list of values to tick (ENUM fields:
// their enumValues; a count when the backend gives one), typed words (text),
// or a range (number, amount, date; its smallest and largest value when
// known, as ISO text for dates)
export type ColumnFacet =
  | { kind: "values"; values: { value: string; label?: string; count?: number }[] }
  | { kind: "text" }
  | { kind: "boolean" }
  | { kind: "range"; min: string | number | null; max: string | number | null };

export type SourceFacets = Record<string, ColumnFacet>;

// The Chart element's nine types, grouped in the picker by what they show
// (utils/chart/chartTypes.ts)
export type ChartType =
  | "kpi"
  | "gauge"
  | "line"
  | "area"
  | "bar"
  | "barH"
  | "pie"
  | "donut"
  | "treemap";

// Colour sets a chart can use (CHART_PALETTES)
export type ChartPaletteId = "vivid" | "ocean" | "forest" | "sunset" | "mono";

// How a chart turns rows into one number: "count" counts rows, the others
// use a number or amount column
export type ChartAggregation = "count" | "sum" | "avg" | "min" | "max";

// Buckets for a date column on a chart's axis
export type DateGranularity = "day" | "week" | "month" | "quarter" | "year";

export interface ChartMeasure {
  aggregation: ChartAggregation;
  // Not used by "count"
  column?: string;
  columnLabel?: string;
}

// A column whose values become the chart's categories (bars, slices, points)
export interface ChartDimension {
  column: string;
  label: string;
  type: DataColumnType;
  // Date columns only
  granularity?: DateGranularity;
  // A choice field: its values' words, in the field's order (DataColumn.choices)
  choices?: ColumnChoice[];
  // A yes / no field: "true" / "false" print as Yes / No
  yesNo?: boolean;
}

// One line or set of bars; split by a column it becomes one per value
export interface ChartSeriesBinding {
  measure: ChartMeasure;
  splitBy?: ChartDimension;
  // Horizontal bars only: drawn as a line over the bars (the CDP app's "Show as")
  renderAs?: "line";
}

// What a chart shows and how it looks. Saved as JSON in the chart's
// `com.cdp.chart.binding` JRXML property, next to an image of the chart;
// its numbers are never saved, they are fetched each time. Without a source
// the chart shows sample numbers in the designer and prints nothing.
export interface ChartBinding {
  chartType: ChartType;
  // Printed above the chart; empty for none
  title: string;
  showLegend: boolean;
  palette: ChartPaletteId;
  // A colour of its own for some values, over the colour set ("#rrggbb" by
  // colour key: a category / split value as stored, "series2", "__other__",
  // "__blank__", "__single" for a KPI's number; chartColorKeys in chartOption.ts)
  colors?: Record<string, string>;
  // A short note printed under the chart (e.g. where the numbers come from)
  note?: string;
  // Where the numbers come from. projectId is never stored by the designer
  // (a template has no project): the report bands set it to the run's
  // project ({{projectId}}) for the server; without it the designer's numbers
  // are every project's
  projectId?: string;
  sourceId?: string;
  sourceName?: string;
  // The CDP entity the source reads (sent as entityName)
  entityName?: string;
  // KPI, gauge, pie, donut, tree map: the number shown
  measure?: ChartMeasure;
  // Line, area, bars, pie, donut: the categories; tree map: its groups
  dimension?: ChartDimension;
  // Tree map: the items inside each group
  level2?: ChartDimension;
  // Line, area, bars: one entry per line or set of bars
  series?: ChartSeriesBinding[];
  // Bars and areas on top of each other instead of side by side
  stacked?: boolean;
  // Gauge: the ends of the scale (the CDP app's Gauge range); none = Auto
  // (0 to a round number above the value, as the CDP app's computeAutoGaugeRange)
  gaugeMin?: number;
  gaugeMax?: number;
  filters?: TableFilter[];
}

// ── Chart numbers: the CDP analytics endpoint (POST /v2/analytics/aggregate) ──
// Exactly the contract the CDP app's dashboards use (cdp-fe-app,
// packages/core/api/src/analytics/aggregate.api.ts): one request per series.

export type AggregationType = "COUNT" | "SUM" | "AVG" | "MIN" | "MAX";
export type AggregateGranularity = "DAY" | "WEEK" | "MONTH" | "QUARTER" | "YEAR";

export interface AggregateMeasure {
  aggregation: AggregationType;
  // Every aggregation except COUNT
  property?: string;
}

export interface AggregateDimension {
  property: string;
  granularity?: AggregateGranularity;
}

export interface AggregateSplitBy {
  property: string;
  limit?: number;
}

export interface AggregateRequest {
  // The CDP entity read (e.g. cdp_ProcurementRegister)
  entityName: string;
  measure: AggregateMeasure;
  dimension?: AggregateDimension;
  splitBy?: AggregateSplitBy;
  // The chart's own filters
  filter?: JmixFilter;
  // Report-wide: the project (project.id); the backend applies globalFilter AND filter
  globalFilter?: JmixFilter;
  limit?: number;
}

// One group: its key (a date bucket's first day as YYYY-MM-DD; null for empty
// cells), its label, the aggregated number and how many rows it has
export interface AggregateRow {
  key: string | null;
  label: string | null;
  value: number | null;
  count: number;
}

export interface AggregateSeries {
  key: string | null;
  label: string | null;
  rows: AggregateRow[];
}

export interface AggregateResult {
  entityName: string;
  dimension?: AggregateDimension;
  measure: AggregateMeasure;
  splitBy?: AggregateSplitBy;
  rows?: AggregateRow[];
  // With splitBy: the rows again, once per split value
  series?: AggregateSeries[];
  totalValue: number | null;
  totalCount: number;
  truncated: boolean;
}

// A table named by Report Data (its chart icon clicked)
export interface ReportSourceRef {
  sourceId: string;
  sourceName: string;
}
