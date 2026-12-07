<template>
  <!-- The project's fields, lists and tables: drag a detail (name, status…)
       onto the page, a list onto the Detail section, or a table (or one
       column) onto a table. A template has no project: every project has the
       same fields, so only their names are shown here; the PDF fills them in
       from the project chosen in Preview PDF. -->
  <div class="rdp">
    <!-- Help that comes by itself (this note and the hint under the search):
         only in Tutorial mode -->
    <p v-if="help.tutorialMode" class="rdp-sample-note">
      <Info :size="12" aria-hidden="true" />
      <span>{{ t("reportData.sampleNote") }}</span>
    </p>

    <!-- No title: the panel's tab names it -->
    <div class="rdp-head">
      <label class="rdp-search">
        <Search :size="13" aria-hidden="true" />
        <input v-model="query" type="text" :placeholder="t('reportData.search')" />
      </label>
      <button
        type="button"
        class="rdp-icon-btn"
        :title="t('reportData.reload')"
        :aria-label="t('reportData.reload')"
        @click="reload"
      >
        <RefreshCw :size="13" :class="{ spinning: reloading }" />
      </button>
    </div>

    <section class="rdp-project">
      <div class="rdp-project-body">
        <div v-if="entities.isError.value" class="rdp-message is-error">
          {{ t("reportData.tablesLoadFailed") }}
          <button type="button" class="rdp-link" @click="entities.refetch()">{{ t("reportData.retry") }}</button>
        </div>

        <!-- Details: text items (names only: the report fills them in) -->
        <div v-if="visibleFields.length" class="rdp-group is-first">{{ t("reportData.details") }}</div>
        <ul class="rdp-list">
          <li
            v-for="field in visibleFields"
            :key="field.key"
            class="rdp-item"
            draggable="true"
            :title="t(field.type === 'image' ? 'reportData.dragImage' : isProjectDateKey(field.key) ? 'reportData.dragDate' : 'reportData.dragDetail')"
            @dragstart="dragField($event, field)"
            @dragend="endDataSourceDrag"
          >
            <!-- Start / finish dates: the Date element's icon (they work like it) -->
            <component :is="isProjectDateKey(field.key) ? CalendarClock : FIELD_ICONS[field.type]" :size="12" class="rdp-type" aria-hidden="true" />
            <span class="rdp-name">{{ field.label }}</span>
            <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
          </li>
        </ul>

        <!-- Location: the whole place (map and address) or one of its fields -->
        <template v-if="locationRows.length">
          <div class="rdp-group">{{ t("reportData.location") }}</div>
          <ul class="rdp-list">
            <li
              v-for="row in locationRows"
              :key="row.field.key"
              class="rdp-item"
              :class="{ 'is-location': row.field.type === 'location' }"
              draggable="true"
              :title="t(row.field.type === 'location' ? 'reportData.dragLocation' : 'reportData.dragDetail')"
              @dragstart="dragField($event, row.field, row.value)"
              @dragend="endDataSourceDrag"
            >
              <component :is="FIELD_ICONS[row.field.type]" :size="12" class="rdp-type" aria-hidden="true" />
              <span class="rdp-name">{{ row.field.label }}</span>
              <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
            </li>
          </ul>
        </template>

        <!-- The project's lists (manager, team, companies): each a table of its rows -->
        <template v-if="listTables.length">
          <div class="rdp-group">{{ t("reportData.lists") }}</div>
          <ul class="rdp-list">
            <li
              v-for="table in listTables"
              :key="table.key"
              class="rdp-item"
              draggable="true"
              :title="t('reportData.dragTable')"
              @dragstart="dragTable($event, table)"
              @dragend="endDataSourceDrag"
            >
              <Table2 :size="12" class="rdp-type" aria-hidden="true" />
              <span class="rdp-name">{{ table.label }}</span>
              <span class="rdp-value">{{ t("reportData.columnCount", table.columns.length) }}</span>
              <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
            </li>
          </ul>
        </template>

        <!-- Tables: drag onto a table or the Detail section; under the CDP
             app's sidebar headings, in its order and with its names -->
        <div v-if="entities.isPending.value" class="rdp-message">{{ t("dataTable.loading") }}</div>
        <div v-if="visibleSources.length" class="rdp-group">{{ t("reportData.tables") }}</div>
        <template v-for="group in tableGroups" :key="group.key">
        <div class="rdp-table-group">{{ group.title }}</div>
        <template v-for="section in group.sections" :key="section.key">
        <div v-if="section.title" class="rdp-table-section">{{ section.title }}</div>
        <ul class="rdp-list" :class="{ 'is-in-section': section.title }">
          <li v-for="source in section.tables" :key="source.id">
            <div
              class="rdp-item is-source"
              draggable="true"
              :title="t('reportData.dragSource')"
              @dragstart="dragSource($event, source)"
              @dragend="endDataSourceDrag"
            >
              <button
                type="button"
                class="rdp-icon-btn"
                :aria-expanded="!!expanded[source.id]"
                :aria-label="t(expanded[source.id] ? 'reportData.collapse' : 'reportData.expand')"
                @click="toggleSource(source.id)"
              >
                <ChevronDown class="rdp-chevron" :class="{ 'is-closed': !expanded[source.id] }" :size="13" />
              </button>
              <Database :size="13" class="rdp-accent" aria-hidden="true" />
              <span class="rdp-name">{{ source.name }}</span>
              <span class="rdp-meta">{{ t("reportData.columnCount", source.columnCount ?? 0) }}</span>
              <!-- As a chart instead of a table: drag it onto the page, or click to add one
                   (hidden for now: SHOW_CHARTS) -->
              <button
                v-if="showCharts"
                type="button"
                class="rdp-icon-btn rdp-chart-btn"
                draggable="true"
                :title="t('reportData.chartFromSource')"
                @dragstart.stop="dragSource($event, source, true)"
                @dragend="endDataSourceDrag"
                @click.stop="emit('add-chart', { sourceId: source.id, sourceName: source.name })"
              >
                <ChartColumn :size="13" aria-hidden="true" />
              </button>
              <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
            </div>

            <div v-if="usedBy(source.id).length" class="rdp-used">
              {{ t("reportData.usedIn", { tables: usedBy(source.id).join(", ") }) }}
            </div>

            <Collapse>
            <ul v-if="expanded[source.id]" class="rdp-list rdp-columns">
              <li v-if="!schemas[source.id]" class="rdp-message">
                {{ t("dataTable.loading") }}
              </li>
              <!-- Standard fields, then the ones the tenant added (headed when both are there) -->
              <template v-for="group in columnGroups(schemas[source.id])" :key="group.key">
                <li v-if="group.title" class="rdp-subgroup" role="presentation">{{ group.title }}</li>
                <li
                  v-for="col in group.columns"
                  :key="col.key"
                  class="rdp-item"
                  draggable="true"
                  :title="t('reportData.dragColumn')"
                  @dragstart="dragColumn($event, source, col)"
                  @dragend="endDataSourceDrag"
                >
                  <component :is="COLUMN_ICONS[col.type]" :size="12" class="rdp-type" aria-hidden="true" />
                  <Zap v-if="col.userDefined" :size="11" class="rdp-bolt" :title="t('reportData.userDefinedField')" />
                  <span class="rdp-name">{{ col.label }}</span>
                  <span class="rdp-meta">{{ t(`dataTable.types.${col.type}`) }}</span>
                </li>
              </template>
            </ul>
            </Collapse>
          </li>
        </ul>
        </template>
        </template>

        <div
          v-if="query.trim() && !visibleFields.length && !locationRows.length && !listTables.length && !visibleSources.length"
          class="rdp-message"
        >
          {{ t("reportData.noMatch") }}
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import Collapse from "../common/Collapse.vue";
import { SHOW_CHARTS, SHOW_LOCATION } from "@/config/appEnvironment";
import { cdpTableName, groupTablesLikeCdp, type TableListGroup } from "@/utils/table/tableGroups";
import { computed, reactive, ref, type Component } from "vue";
import { useI18n } from "vue-i18n";
import {
  Calendar,
  CalendarClock,
  ChartColumn,
  ChevronDown,
  Database,
  DollarSign,
  GripVertical,
  Hash,
  Image as ImageIcon,
  Info,
  MapPin,
  RefreshCw,
  Search,
  Table2,
  Type,
  Zap,
} from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import { entitiesQuery, offeredTables, refreshReportData } from "@/queries/dataSourceQueries";
import { toSourceSchema } from "@/services/helpers/entityMappers";
import { toOfferedProjectLists } from "@/services/helpers/projectMappers";
import { projectFieldCatalog } from "@/utils/projectFieldCatalog";
import { endDataSourceDrag, startDataSourceDrag } from "@/utils/table/dataDrag";
import { PLACE_FIELDS, toPlace } from "@/utils/location/locationElement";
import { collectBoundTables } from "@/utils/table/tableDocument";
import { isChartBound, normalizeChartBinding } from "@/utils/chart/chartTypes";
import { isProjectDateKey } from "@/utils/projectValue";
import { useHelpStore } from "@/stores/help";
import type { Band } from "@/types";
import type {
  DataColumn,
  DataColumnType,
  DataSourceSchema,
  DataSourceSummary,
  ProjectField,
  ProjectFieldType,
  ProjectTable,
  ReportSourceRef,
} from "@/types/dataSource";

const props = defineProps<{ bands: Band[] }>();
const help = useHelpStore();
// A table's chart icon clicked: add a chart set up from that table
const emit = defineEmits<{ "add-chart": [source: ReportSourceRef] }>();
// The chart button on each table (hidden for now, config/appEnvironment.ts)
const showCharts = SHOW_CHARTS;

const { t, locale } = useI18n();

// The element a detail becomes: long texts are Text elements too
const FIELD_ICONS: Record<ProjectFieldType, Component> = {
  text: Type,
  longText: Type,
  image: ImageIcon,
  location: MapPin,
};

const COLUMN_ICONS: Record<DataColumnType, Component> = {
  text: Type,
  number: Hash,
  currency: DollarSign,
  date: Calendar,
};

// ---- The project's fields (sample values) and the tables ---------------------

const expanded = reactive<Record<string, boolean>>({});
const query = ref("");
const reloading = ref(false);

// The project's fields, no values (labels follow the app's language)
const details = computed(() => {
  void locale.value;
  return projectFieldCatalog();
});
// The tables (CDP entities and their columns): the same for every project
const entities = useQuery(entitiesQuery());
const sources = computed<DataSourceSummary[]>(() => offeredTables(entities.data.value ?? []));

// The columns of each opened table (they come with the table list, so they
// are there as soon as a table is)
const schemas = computed(() => {
  const byId: Record<string, DataSourceSchema | undefined> = {};
  for (const id of Object.keys(expanded)) {
    if (!expanded[id]) continue;
    const entity = entities.data.value?.find((e) => e.entityName === id);
    byId[id] = entity ? toSourceSchema(entity) : undefined;
  }
  return byId;
});

function toggleSource(sourceId: string) {
  expanded[sourceId] = !expanded[sourceId];
}

// Fetch the tables again (e.g. after the backend changed them): tables,
// columns, sample rows and chart numbers are marked stale
async function reload() {
  reloading.value = true;
  try {
    await refreshReportData();
  } finally {
    reloading.value = false;
  }
}


// Search matches a detail, a table or one of its (opened) columns
const matches = (text: string) => text.toLowerCase().includes(query.value.trim().toLowerCase());
const searched = (label: string) => !query.value.trim() || matches(label);

// Every detail (every project has them)
const visibleFields = computed<ProjectField[]>(() => details.value.fields.filter((f) => searched(f.label)));

// The project's location: the whole place (a Location element: map and
// address; hidden for now, SHOW_LOCATION) and each of its fields (text), in
// the order of the CDP project form
interface LocationRow {
  field: ProjectField;
  value: string | null;
}
const locationRows = computed<LocationRow[]>(() => {
  const whole: LocationRow = {
    field: { key: "location", label: t("reportData.locationWhole"), type: "location" },
    value: JSON.stringify(toPlace(null)),
  };
  const rows: LocationRow[] = [
    ...(SHOW_LOCATION ? [whole] : []),
    ...PLACE_FIELDS.map((f) => ({
      field: { key: `location.${f}`, label: t(`location.fields.${f}`), type: "text" as const },
      value: null,
    })),
  ];
  return rows.filter((row) => searched(row.field.label));
});

// A table's columns in two groups: the standard fields every tenant has and the
// ones this tenant added; always titled, so base columns
// read as base columns even when the tenant added none
function columnGroups(schema: DataSourceSchema | undefined) {
  const columns = schema?.columns ?? [];
  const standard = columns.filter((c) => !c.userDefined);
  const custom = columns.filter((c) => c.userDefined);
  return [
    { key: "standard", title: t("reportData.standardFields"), columns: standard },
    { key: "custom", title: t("reportData.customFields"), columns: custom },
  ].filter((group) => group.columns.length);
}

// The project's lists (manager, team, companies); the lists and columns
// hidden for now left out (toOfferedProjectLists)
const listTables = computed<ProjectTable[]>(() =>
  toOfferedProjectLists(details.value.tables ?? []).filter((table) => searched(table.label)),
);

const visibleSources = computed<DataSourceSummary[]>(() =>
  sources.value.filter(
    (s) =>
      !query.value.trim() ||
      matches(s.name) ||
      matches(cdpTableName(s.id, s.name)) ||
      !!schemas.value[s.id]?.columns.some((c) => matches(c.label)),
  ),
);

// The tables shown, under the CDP app's sidebar headings (named as it names them)
const tableGroups = computed<TableListGroup[]>(() => groupTablesLikeCdp(visibleSources.value));

// Tables and charts on the report that show each table (a chart by its
// title, or its type when it has none)
const tablesBySource = computed(() => {
  const map: Record<string, string[]> = {};
  for (const table of collectBoundTables(props.bands)) {
    (map[table.binding.sourceId] ??= []).push(table.binding.tableName);
  }
  for (const band of props.bands) {
    for (const el of band.elements ?? []) {
      for (const item of el.type === "frame" ? [el, ...(el.elements ?? [])] : [el]) {
        if (item.type !== "chart") continue;
        const chart = normalizeChartBinding(item.binding);
        if (!isChartBound(chart)) continue;
        (map[chart.sourceId!] ??= []).push(chart.title.trim() || t(`chart.types.${chart.chartType}`));
      }
    }
  }
  return map;
});
const usedBy = (sourceId: string) => tablesBySource.value[sourceId] ?? [];

// ---- Dragging ---------------------------------------------------------------

// A detail carries no value: a template has no project
function dragField(event: DragEvent, field: ProjectField, value: string | null = null) {
  startDataSourceDrag(event, { kind: "projectField", field: { ...field }, value });
}

// A list becomes a table of the project's rows
function dragTable(event: DragEvent, table: ProjectTable) {
  startDataSourceDrag(event, { kind: "projectTable", table: JSON.parse(JSON.stringify(table)) as ProjectTable });
}

// `asChart`: dragged by the row's chart icon (a chart instead of a table)
function dragSource(event: DragEvent, source: DataSourceSummary, asChart = false) {
  startDataSourceDrag(event, {
    kind: "source",
    sourceId: source.id,
    sourceName: source.name,
    ...(asChart ? { asChart: true } : {}),
  });
}

function dragColumn(event: DragEvent, source: DataSourceSummary, column: DataColumn) {
  event.stopPropagation();
  startDataSourceDrag(event, { kind: "column", sourceId: source.id, sourceName: source.name, column });
}
</script>

<style scoped>
/* Where the values come from: the sample project */
.rdp-sample-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0 0 10px;
  padding: 8px 10px;
  border: 1px solid #ddd6fe;
  border-radius: 8px;
  background: #f7f5ff;
  color: #4c3aa8;
  font-size: 11.5px;
  line-height: 1.4;
}

.rdp-sample-note svg {
  flex-shrink: 0;
  margin-top: 2px;
}

/* User-defined fields: a bolt, as the CDP app's ⚡ */
.rdp-bolt {
  flex: none;
  color: #f59e0b;
}

.rdp-chevron {
  transition: transform 0.15s ease;
}

.rdp-chevron.is-closed {
  transform: rotate(-90deg);
}

.rdp {
  padding: 2px 0 10px;
}

.rdp-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
}

.rdp-head .rdp-search {
  flex: 1;
  min-width: 0;
  margin: 0;
}

.rdp-group {
  display: block;
  margin: 14px 0 6px;
  padding-top: 14px;
  border-top: 1px solid #eeedf3;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6f6a7e;
}

/* The first heading needs no line above it */
.rdp-group.is-first {
  margin-top: 2px;
  padding-top: 0;
  border-top: none;
}

/* The CDP sidebar's headings over the tables ("CONTRACT MANAGEMENT"), and
   its sub-headings ("Contract Monitoring") with their tables set in */
.rdp-table-group {
  margin: 12px 0 4px 2px;
  padding-top: 8px;
  border-top: 1px solid #f0eff5;
  color: #45425a;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.rdp-group + .rdp-table-group {
  margin-top: 4px;
  padding-top: 0;
  border-top: none;
}

.rdp-table-section {
  margin: 4px 0 2px 8px;
  color: #6f6a7e;
  font-size: 11.5px;
  font-weight: 600;
}

.rdp-list.is-in-section {
  margin-left: 12px;
  padding-left: 6px;
  border-left: 1px solid #ebe9f3;
}

.rdp-search {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 12px;
  padding: 0 10px;
  height: 32px;
  border: 1px solid var(--prop-border-color, #e5e7eb);
  border-radius: 8px;
  background: #fff;
  color: #9ca3af;
}


.rdp-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  font-size: 12px;
  background: transparent;
  color: #1f2937;
}

.rdp-project {
  margin-bottom: 6px;
}

.rdp-project-body {
  padding: 0;
}

.rdp-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.rdp-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 30px;
  box-sizing: border-box;
  padding: 3px 6px;
  border: 1px solid transparent;
  border-radius: 6px;
  font-size: 12.5px;
  color: #27272a;
  cursor: grab;
  user-select: none;
}

.rdp-item:hover {
  background: #f6f4fc;
}

/* The field's type in a small purple badge, like the tiles' icons */
.rdp-item > .rdp-type {
  flex: none;
  box-sizing: content-box;
  padding: 4px;
  border-radius: 5px;
  background: #f1edfe;
  color: #6440f4;
}

.rdp-item.is-source {
  padding-left: 2px;
}

/* The whole place: the row that adds a Location element */
.rdp-item.is-location .rdp-name {
  font-weight: 600;
}

.rdp-columns .rdp-item {
  margin-left: 22px;
}

.rdp-subgroup {
  margin: 6px 0 2px 30px;
  color: #8a8799;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.rdp-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #1f2937;
}

.rdp-value {
  flex: 0 1 45%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: #6b7280;
}

.rdp-meta {
  flex-shrink: 0;
  font-size: 10.5px;
  color: #9ca3af;
}

.rdp-accent {
  flex-shrink: 0;
  color: #6440f4;
}

.rdp-type,
.rdp-grip {
  flex-shrink: 0;
  color: #9ca3af;
}

.rdp-used {
  margin: 1px 0 2px 28px;
  font-size: 10.5px;
  color: #059669;
}

.rdp-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
}

.rdp-icon-btn:hover {
  background: #eef0f4;
}

/* A table's chart icon: drag it (or click it) for a chart */
.rdp-chart-btn {
  margin-left: 4px;
  cursor: grab;
}

.rdp-chart-btn:hover,
.rdp-chart-btn:focus-visible {
  outline: none;
  background: #f1edff;
  color: #6440f4;
}

.rdp-message {
  padding: 6px 4px;
  font-size: 12px;
  font-style: italic;
  color: #9ca3af;
}

.rdp-message.is-error {
  color: #dc2626;
  font-style: normal;
}

.rdp-link {
  margin-left: 4px;
  padding: 0;
  border: none;
  background: none;
  color: #6440f4;
  font-size: 12px;
  text-decoration: underline;
  cursor: pointer;
}

.spinning {
  animation: rdp-spin 0.9s linear infinite;
}

@keyframes rdp-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
