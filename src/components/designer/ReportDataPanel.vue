<template>
  <!-- The report's projects (chosen in the header): drag a detail (name, logo…) onto the page, or a
       table source (or one column) onto a table -->
  <div class="rdp">
    <div class="rdp-head">
      <h4>{{ t("reportData.title") }}</h4>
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

    <p v-if="!projects.length" class="rdp-hint">{{ t("reportData.noProjects") }}</p>

    <template v-else>
      <!-- One tab per project (its logo and name; name and code in the
           tooltip): the same tables in each, with that project's data.
           Tabs wrap onto more rows in the narrow panel. -->
      <div class="rdp-tabs" role="tablist" :aria-label="t('reportData.projectTabs')" @keydown="onTabKeydown">
        <button
          v-for="project in projects"
          :key="project.id"
          :ref="(el) => (tabRefs[project.id] = el as HTMLElement | null)"
          type="button"
          role="tab"
          class="rdp-tab"
          :class="{ active: project.id === activeId }"
          :aria-selected="project.id === activeId"
          :tabindex="project.id === activeId ? 0 : -1"
          :title="[details[project.id]?.name || project.name, details[project.id]?.code].filter(Boolean).join(' · ')"
          @click="activeId = project.id"
        >
          <img v-if="logoOf(project.id)" :src="logoOf(project.id)!" class="rdp-tab-logo" alt="" />
          <FolderKanban v-else :size="13" aria-hidden="true" />
          <span class="rdp-tab-name">{{ details[project.id]?.name || project.name }}</span>
        </button>
      </div>

      <label class="rdp-search">
        <Search :size="13" aria-hidden="true" />
        <input v-model="query" type="text" :placeholder="t('reportData.search')" />
      </label>
      <p class="rdp-hint">{{ t("reportData.hint") }}</p>
    </template>

    <!-- The chosen tab's project: its details and its tables -->
    <section v-if="activeProject" :key="activeProject.id" class="rdp-project" role="tabpanel">
      <div class="rdp-project-head">
        <span class="rdp-name">{{ activeProject.name }}</span>
        <span class="rdp-meta">{{ details[activeProject.id]?.code }}</span>
      </div>

      <div v-for="project in [activeProject]" :key="project.id" class="rdp-project-body">
        <div v-if="failed[project.id]" class="rdp-message is-error">
          {{ failureText(project, failed[project.id]!) }}
          <button type="button" class="rdp-link" @click="retryProject(project.id)">{{ t("reportData.retry") }}</button>
        </div>
        <div v-else-if="!details[project.id]" class="rdp-message">{{ t("dataTable.loading") }}</div>

        <template v-else>
          <!-- Details: text items (the logo an image item) -->
          <div v-if="visibleFields(project.id).length" class="rdp-group">{{ t("reportData.details") }}</div>
          <ul class="rdp-list">
            <li
              v-for="field in visibleFields(project.id)"
              :key="field.key"
              class="rdp-item"
              draggable="true"
              :title="t(field.type === 'image' ? 'reportData.dragImage' : isProjectDateKey(field.key) ? 'reportData.dragDate' : 'reportData.dragDetail')"
              @dragstart="dragField($event, project, field)"
              @dragend="endDataSourceDrag"
            >
              <!-- Start / finish dates: the Date element's icon (they work like it) -->
              <component :is="isProjectDateKey(field.key) ? CalendarClock : FIELD_ICONS[field.type]" :size="12" class="rdp-type" aria-hidden="true" />
              <span class="rdp-name">{{ field.label }}</span>
              <img
                v-if="field.type === 'image' && valueOf(project.id, field.key)"
                :src="valueOf(project.id, field.key)!"
                class="rdp-thumb"
                alt=""
              />
              <span v-else class="rdp-value" :title="valueOf(project.id, field.key) ?? ''">
                {{ valueOf(project.id, field.key) }}
              </span>
              <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
            </li>
          </ul>

          <!-- Location: the whole place (map and address) or one of its fields -->
          <template v-if="locationRows(project.id).length">
            <div class="rdp-group">{{ t("reportData.location") }}</div>
            <ul class="rdp-list">
              <li
                v-for="row in locationRows(project.id)"
                :key="row.field.key"
                class="rdp-item"
                :class="{ 'is-location': row.field.type === 'location' }"
                draggable="true"
                :title="t(row.field.type === 'location' ? 'reportData.dragLocation' : 'reportData.dragDetail')"
                @dragstart="dragField($event, project, row.field, row.value)"
                @dragend="endDataSourceDrag"
              >
                <component :is="FIELD_ICONS[row.field.type]" :size="12" class="rdp-type" aria-hidden="true" />
                <span class="rdp-name">{{ row.field.label }}</span>
                <span class="rdp-value" :title="row.shown">{{ row.shown }}</span>
                <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
              </li>
            </ul>
          </template>

          <!-- The project's lists (manager, team, companies, contracts): each a table of its rows -->
          <template v-if="listTables(project.id).length">
            <div class="rdp-group">{{ t("reportData.lists") }}</div>
            <ul class="rdp-list">
              <li
                v-for="table in listTables(project.id)"
                :key="table.key"
                class="rdp-item"
                draggable="true"
                :title="t('reportData.dragTable')"
                @dragstart="dragTable($event, project, table)"
                @dragend="endDataSourceDrag"
              >
                <Table2 :size="12" class="rdp-type" aria-hidden="true" />
                <span class="rdp-name">{{ table.label }}</span>
                <span class="rdp-value">{{ t("reportData.listRows", table.rows.length) }}</span>
                <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
              </li>
            </ul>
          </template>

          <!-- The project's user-defined fields: name and value -->
          <template v-if="moreDetailFields(project.id).length">
            <div class="rdp-group">{{ t("reportData.moreDetails") }}</div>
            <ul class="rdp-list">
              <li
                v-for="field in moreDetailFields(project.id)"
                :key="field.key"
                class="rdp-item"
                draggable="true"
                :title="t('reportData.dragDetail')"
                @dragstart="dragField($event, project, field)"
                @dragend="endDataSourceDrag"
              >
                <Type :size="12" class="rdp-type" aria-hidden="true" />
                <span class="rdp-name">{{ field.label }}</span>
                <span v-if="field.label !== valueOf(project.id, field.key)" class="rdp-value" :title="valueOf(project.id, field.key) ?? ''">
                  {{ valueOf(project.id, field.key) }}
                </span>
                <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
              </li>
            </ul>
          </template>

          <!-- Tables: drag onto a table or the Detail section; under the CDP
               app's sidebar headings, in its order and with its names -->
          <div v-if="visibleSources(project.id).length" class="rdp-group">{{ t("reportData.tables") }}</div>
          <template v-for="group in tableGroups(project.id)" :key="group.key">
          <div class="rdp-table-group">{{ group.title }}</div>
          <template v-for="section in group.sections" :key="section.key">
          <div v-if="section.title" class="rdp-table-section">{{ section.title }}</div>
          <ul class="rdp-list" :class="{ 'is-in-section': section.title }">
            <li v-for="source in section.tables" :key="source.id">
              <div
                class="rdp-item is-source"
                draggable="true"
                :title="t('reportData.dragSource')"
                @dragstart="dragSource($event, project, source)"
                @dragend="endDataSourceDrag"
              >
                <button
                  type="button"
                  class="rdp-icon-btn"
                  :aria-expanded="!!expanded[sourceKey(project.id, source.id)]"
                  :aria-label="t(expanded[sourceKey(project.id, source.id)] ? 'reportData.collapse' : 'reportData.expand')"
                  @click="toggleSource(project.id, source.id)"
                >
                  <ChevronDown
                    class="rdp-chevron"
                    :class="{ 'is-closed': !expanded[sourceKey(project.id, source.id)] }"
                    :size="13"
                  />
                </button>
                <Database :size="13" class="rdp-accent" aria-hidden="true" />
                <span class="rdp-name">{{ source.name }}</span>
                <span class="rdp-meta">{{ source.rowCount !== undefined ? t("reportData.rows", source.rowCount) : t("reportData.columnCount", source.columnCount ?? 0) }}</span>
                <!-- As a chart instead of a table: drag it onto the page, or click to add one
                     (hidden for now: SHOW_CHARTS) -->
                <button
                  v-if="showCharts"
                  type="button"
                  class="rdp-icon-btn rdp-chart-btn"
                  draggable="true"
                  :title="t('reportData.chartFromSource')"
                  @dragstart.stop="dragSource($event, project, source, true)"
                  @dragend="endDataSourceDrag"
                  @click.stop="emit('add-chart', { projectId: project.id, projectName: project.name, sourceId: source.id, sourceName: source.name })"
                >
                  <ChartColumn :size="13" aria-hidden="true" />
                </button>
                <GripVertical :size="12" class="rdp-grip" aria-hidden="true" />
              </div>

              <div v-if="usedBy(project.id, source.id).length" class="rdp-used">
                {{ t("reportData.usedIn", { tables: usedBy(project.id, source.id).join(", ") }) }}
              </div>

              <Collapse>
              <ul v-if="expanded[sourceKey(project.id, source.id)]" class="rdp-list rdp-columns">
                <li v-if="!schemas[sourceKey(project.id, source.id)]" class="rdp-message">
                  {{ t("dataTable.loading") }}
                </li>
                <!-- Standard fields, then the ones the tenant added (headed when both are there) -->
                <template v-for="group in columnGroups(schemas[sourceKey(project.id, source.id)])" :key="group.key">
                  <li v-if="group.title" class="rdp-subgroup" role="presentation">{{ group.title }}</li>
                  <li
                    v-for="col in group.columns"
                    :key="col.key"
                    class="rdp-item"
                    draggable="true"
                    :title="t('reportData.dragColumn')"
                    @dragstart="dragColumn($event, project, source, col)"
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
            v-if="query.trim() && !visibleFields(project.id).length && !locationRows(project.id).length && !listTables(project.id).length && !moreDetailFields(project.id).length && !visibleSources(project.id).length"
            class="rdp-message"
          >
            {{ t("reportData.noMatch") }}
          </div>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import Collapse from "../common/Collapse.vue";
import { SHOW_CHARTS, SHOW_LOCATION, SHOW_USER_DEFINED_FIELDS } from "@/config/appEnvironment";
import { cdpTableName, groupTablesLikeCdp, type TableListGroup } from "@/utils/table/tableGroups";
import { computed, nextTick, reactive, ref, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";
import {
  Calendar,
  CalendarClock,
  ChartColumn,
  ChevronDown,
  Database,
  DollarSign,
  FolderKanban,
  GripVertical,
  Hash,
  Image as ImageIcon,
  MapPin,
  RefreshCw,
  Search,
  Table2,
  Type,
  Zap,
} from "@lucide/vue";
import { useQueries, useQuery } from "@tanstack/vue-query";
import { entitiesQuery, offeredTables, refreshReportData } from "@/queries/dataSourceQueries";
import { toSourceSchema } from "@/services/helpers/entityMappers";
import { projectQuery } from "@/queries/projectQueries";
import { toOfferedProjectLists, toProjectDetails } from "@/services/helpers/projectMappers";
import { endDataSourceDrag, startDataSourceDrag } from "@/utils/table/dataDrag";
import { PLACE_FIELDS, toPlace } from "@/utils/location/locationElement";
import { collectBoundTables } from "@/utils/table/tableDocument";
import { isChartBound, normalizeChartBinding } from "@/utils/chart/chartTypes";
import { isProjectDateKey } from "@/utils/projectValue";
import type { Band } from "@/types";
import type {
  DataColumn,
  DataColumnType,
  DataSourceSchema,
  DataSourceSummary,
  ProjectDetails,
  ProjectField,
  ProjectFieldType,
  ProjectTable,
  ReportProject,
  ReportSourceRef,
} from "@/types/dataSource";

// The projects are chosen in the designer's header
const props = defineProps<{ bands: Band[]; projects: ReportProject[] }>();
// A table's chart icon clicked: add a chart set up from that table
const emit = defineEmits<{ "add-chart": [source: ReportSourceRef] }>();
// The chart button on each table (hidden for now, config/appEnvironment.ts)
const showCharts = SHOW_CHARTS;

const { t } = useI18n();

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

// ---- Each project's details and sources -----------------------------------

const expanded = reactive<Record<string, boolean>>({});
const query = ref("");
const reloading = ref(false);

const sourceKey = (projectId: string, sourceId: string) => `${projectId}/${sourceId}`;

// Every chosen project's details and sources (TanStack Query: fetched once,
// shared with the picker, the Location panel and the AI assistant)
const projectResults = useQueries({ queries: computed(() => props.projects.map((p) => projectQuery(p.id))) });
// The tables (CDP entities and their columns): the same for every project
const entities = useQuery(entitiesQuery());

const details = computed(() => {
  const byId: Record<string, ProjectDetails | undefined> = {};
  props.projects.forEach((p, i) => {
    const project = projectResults.value[i]?.data;
    byId[p.id] = project ? toProjectDetails(project, p.id) : undefined;
  });
  return byId;
});
const sources = computed(() => {
  const byId: Record<string, DataSourceSummary[]> = {};
  const tables = offeredTables(entities.data.value ?? []);
  props.projects.forEach((p) => (byId[p.id] = tables));
  return byId;
});
// Why a project's data can't be shown: the project isn't in the list the
// backend gives (deleted, or this login can't see it), its request failed, or
// the tables (entities) couldn't be read
type ProjectFailure = "missing" | "project" | "tables";
const failed = computed(() => {
  const byId: Record<string, ProjectFailure | undefined> = {};
  props.projects.forEach((p, i) => {
    const result = projectResults.value[i];
    byId[p.id] = result?.isError
      ? "project"
      : result?.isSuccess && result.data === null
        ? "missing"
        : entities.isError.value
          ? "tables"
          : undefined;
  });
  return byId;
});
const failureText = (project: ReportProject, failure: ProjectFailure) =>
  failure === "missing"
    ? t("reportData.projectMissing", { project: project.name })
    : failure === "tables"
      ? t("reportData.tablesLoadFailed")
      : t("reportData.loadFailed");
// A project the list doesn't have: its id in the console, to compare with the list's answer
watch(failed, (now) => {
  for (const p of props.projects) {
    if (now[p.id] === "missing") console.warn(`[Report Data] Project ${p.id} (${p.name}) is not in the projects list (cdp_Project)`);
  }
});

function retryProject(id: string) {
  const i = props.projects.findIndex((p) => p.id === id);
  projectResults.value[i]?.refetch();
  if (entities.isError.value) entities.refetch();
}

// The columns of each opened source
const openSources = computed(() =>
  Object.keys(expanded)
    .filter((key) => expanded[key])
    .map((key) => key.split("/") as [string, string]),
);
// (they come with the table list, so they are there as soon as a table is)
const schemas = computed(() => {
  const byKey: Record<string, DataSourceSchema | undefined> = {};
  openSources.value.forEach(([projectId, sourceId]) => {
    const entity = entities.data.value?.find((e) => e.entityName === sourceId);
    byKey[sourceKey(projectId, sourceId)] = entity ? toSourceSchema(entity) : undefined;
  });
  return byKey;
});

function toggleSource(projectId: string, sourceId: string) {
  const key = sourceKey(projectId, sourceId);
  expanded[key] = !expanded[key];
}

// ---- Tabs: one project shown at a time ------------------------------------

const activeId = ref("");
const activeProject = computed(() => props.projects.find((p) => p.id === activeId.value));
const tabRefs: Record<string, HTMLElement | null> = {};

// Load newly chosen projects; a project just added opens in its tab, and
// when the open one is removed the first one opens
watch(
  () => props.projects.map((p) => p.id),
  (ids, before) => {
    const added = before ? ids.filter((id) => !before.includes(id)) : [];
    if (added.length) activeId.value = added[added.length - 1]!;
    else if (!ids.includes(activeId.value)) activeId.value = ids[0] ?? "";
  },
  { immediate: true },
);

// Left / right arrows (and Home / End) move between tabs
function onTabKeydown(event: KeyboardEvent) {
  const ids = props.projects.map((p) => p.id);
  const at = ids.indexOf(activeId.value);
  const next =
    event.key === "ArrowRight" ? ids[(at + 1) % ids.length]
    : event.key === "ArrowLeft" ? ids[(at - 1 + ids.length) % ids.length]
    : event.key === "Home" ? ids[0]
    : event.key === "End" ? ids[ids.length - 1]
    : undefined;
  if (!next) return;
  event.preventDefault();
  activeId.value = next;
  nextTick(() => {
    tabRefs[next]?.focus();
  });
}

// Fetch everything again (e.g. after the backend changed a project): every
// project, source, column, table row and chart number is marked stale
async function reload() {
  reloading.value = true;
  try {
    await refreshReportData();
  } finally {
    reloading.value = false;
  }
}

const valueOf = (projectId: string, key: string) => details.value[projectId]?.values[key] ?? null;
const logoOf = (projectId: string) => {
  const logo = details.value[projectId]?.fields.find((f) => f.type === "image");
  return logo ? valueOf(projectId, logo.key) : null;
};

// Search matches a detail, a source or one of its (loaded) columns
const matches = (text: string) => text.toLowerCase().includes(query.value.trim().toLowerCase());

// A detail with nothing in it isn't listed (there is nothing to drag)
const hasValue = (value: string | null | undefined) => !!value && value.trim() !== "";

const visibleFields = (projectId: string): ProjectField[] =>
  (details.value[projectId]?.fields ?? []).filter(
    (f) => hasValue(valueOf(projectId, f.key)) && (!query.value.trim() || matches(f.label)),
  );

// The project's location: the whole place (a Location element: map and
// address; hidden for now, SHOW_LOCATION) and each of its fields (text), in
// the order of the CDP project form
interface LocationRow {
  field: ProjectField;
  value: string | null;
  shown: string;
}
const locationRows = (projectId: string): LocationRow[] => {
  const location = details.value[projectId]?.location;
  if (!location) return [];
  const place = toPlace(location);
  if (PLACE_FIELDS.every((f) => !place[f])) return [];
  const whole: LocationRow = {
    field: { key: "location", label: t("reportData.locationWhole"), type: "location" },
    value: JSON.stringify(place),
    shown: [place.city, place.country].filter(Boolean).join(", "),
  };
  const rows: LocationRow[] = [
    ...(SHOW_LOCATION ? [whole] : []),
    ...PLACE_FIELDS.map((f) => {
      // A coordinate of 0 means "not set" (no project sits on that line)
      const unset = (f === "latitude" || f === "longitude") && Number(place[f]) === 0;
      return {
        field: { key: `location.${f}`, label: t(`location.fields.${f}`), type: "text" as const },
        value: unset ? null : place[f] || null,
        shown: place[f],
      };
    }),
  ];
  return rows.filter((row) => hasValue(row.value) && (!query.value.trim() || matches(row.field.label)));
};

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

// The project's lists (manager, team, companies), empty ones too; the lists
// and columns hidden for now left out (toOfferedProjectLists)
const listTables = (projectId: string): ProjectTable[] =>
  toOfferedProjectLists(details.value[projectId]?.tables ?? []).filter(
    (table) => !query.value.trim() || matches(table.label),
  );

// (hidden for now: SHOW_USER_DEFINED_FIELDS)
const moreDetailFields = (projectId: string): ProjectField[] =>
  (SHOW_USER_DEFINED_FIELDS ? (details.value[projectId]?.moreDetails ?? []) : []).filter(
    (field) => hasValue(valueOf(projectId, field.key)) && (!query.value.trim() || matches(field.label)),
  );

const visibleSources = (projectId: string): DataSourceSummary[] =>
  (sources.value[projectId] ?? []).filter(
    (s) =>
      !query.value.trim() ||
      matches(s.name) ||
      matches(cdpTableName(s.id, s.name)) ||
      !!schemas.value[sourceKey(projectId, s.id)]?.columns.some((c) => matches(c.label)),
  );

// The tables shown, under the CDP app's sidebar headings (named as it names them)
const tableGroups = (projectId: string): TableListGroup[] => groupTablesLikeCdp(visibleSources(projectId));

// Tables and charts on the report that show each source (a chart by its
// title, or its type when it has none)
const tablesBySource = computed(() => {
  const map: Record<string, string[]> = {};
  for (const table of collectBoundTables(props.bands)) {
    const key = sourceKey(table.binding.projectId, table.binding.sourceId);
    (map[key] ??= []).push(table.binding.tableName);
  }
  for (const band of props.bands) {
    for (const el of band.elements ?? []) {
      for (const item of el.type === "frame" ? [el, ...(el.elements ?? [])] : [el]) {
        if (item.type !== "chart") continue;
        const chart = normalizeChartBinding(item.binding);
        if (!isChartBound(chart)) continue;
        const key = sourceKey(chart.projectId!, chart.sourceId!);
        (map[key] ??= []).push(chart.title.trim() || t(`chart.types.${chart.chartType}`));
      }
    }
  }
  return map;
});
const usedBy = (projectId: string, sourceId: string) =>
  tablesBySource.value[sourceKey(projectId, sourceId)] ?? [];

// ---- Dragging ---------------------------------------------------------------

function dragField(event: DragEvent, project: ReportProject, field: ProjectField, value = valueOf(project.id, field.key)) {
  startDataSourceDrag(event, {
    kind: "projectField",
    projectId: project.id,
    projectName: project.name,
    field: { ...field },
    value,
  });
}

// A list becomes a table of the project's rows
function dragTable(event: DragEvent, project: ReportProject, table: ProjectTable) {
  startDataSourceDrag(event, {
    kind: "projectTable",
    projectId: project.id,
    projectName: project.name,
    table: JSON.parse(JSON.stringify(table)) as ProjectTable,
  });
}

// `asChart`: dragged by the row's chart icon (a chart instead of a table)
function dragSource(event: DragEvent, project: ReportProject, source: DataSourceSummary, asChart = false) {
  startDataSourceDrag(event, {
    kind: "source",
    projectId: project.id,
    projectName: project.name,
    sourceId: source.id,
    sourceName: source.name,
    ...(asChart ? { asChart: true } : {}),
  });
}

function dragColumn(
  event: DragEvent,
  project: ReportProject,
  source: DataSourceSummary,
  column: DataColumn,
) {
  event.stopPropagation();
  startDataSourceDrag(event, {
    kind: "column",
    projectId: project.id,
    projectName: project.name,
    sourceId: source.id,
    sourceName: source.name,
    column,
  });
}

</script>

<style scoped>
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
  padding: 10px 0;
}

.rdp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rdp-head h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.rdp-group {
  display: block;
  margin: 10px 0 4px;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #9ca3af;
}

.rdp-group {
  margin: 8px 0 2px 2px;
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
  margin: 10px 0 6px;
  padding: 0 8px;
  height: 30px;
  border: 1px solid var(--prop-border-color, #e5e7eb);
  border-radius: 6px;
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

.rdp-hint {
  margin: 6px 0 8px;
  font-size: 11px;
  line-height: 1.4;
  color: #9ca3af;
}

/* Project tabs: equal columns, wrapping onto more rows; a tab alone on the
   last row keeps its column's width */
.rdp-tabs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 4px;
  margin: 10px 0 0;
  padding: 3px;
  border-radius: 8px;
  background: #f3f4f6;
}

.rdp-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  max-width: 100%;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  font-size: 11.5px;
  color: #6b7280;
  cursor: pointer;
}

.rdp-tab:hover {
  color: #1f2937;
  background: rgba(255, 255, 255, 0.6);
}

.rdp-tab.active {
  border-color: #ddd6fe;
  background: #fff;
  color: #5b3ee0;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.rdp-tab:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: -2px;
}

.rdp-tab svg {
  flex-shrink: 0;
  color: #6440f4;
}

.rdp-tab-logo {
  width: 16px;
  height: 16px;
  border-radius: 3px;
  object-fit: cover;
  flex-shrink: 0;
}

.rdp-tab-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rdp-project {
  margin-bottom: 6px;
  border: 1px solid var(--prop-border-color, #e5e7eb);
  border-radius: 8px;
  background: #fff;
}

/* The open project's full name and code */
.rdp-project-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px 2px;
  font-size: 12px;
}

.rdp-project-head .rdp-name {
  font-weight: 600;
  white-space: normal;
}

.rdp-project-body {
  padding: 0 6px 6px;
}

.rdp-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.rdp-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: 6px;
  font-size: 12px;
  cursor: grab;
  user-select: none;
}

.rdp-item:hover {
  border-color: #c4b5fd;
  background: #f4f1ff;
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

.rdp-thumb {
  width: 18px;
  height: 18px;
  border-radius: 3px;
  object-fit: cover;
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
