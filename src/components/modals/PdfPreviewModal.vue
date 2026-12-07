<template>
  <BaseModal
    :visible="visible"
    :title="t('pdfPreview.title')"
    :showFooter="false"
    @update:visible="$emit('update:visible', $event)"
    @cancel="closeModal"
    :contentClass="'pdf-preview-modal'"
    :bodyHeight="'90vh'"
    :contentStyle="{
      width: '98vw',
      maxWidth: 'none',
      height: '98vh',
      maxHeight: '98vh',
    }"
    :bodyStyle="{ padding: '0', overflow: 'hidden', display: 'flex' }"
  >
    <div class="pdf-preview-body">
      <!-- The report's tables and charts, in page order, and the data each one
           prints (read-only) -->
      <div class="tables-panel" v-show="showTables">
        <div class="tables-head">
          <h4>{{ t("pdfPreview.data.title") }}</h4>
          <span class="muted">{{ t("pdfPreview.tables.readOnly") }}</span>
        </div>
        <div class="tables-list">
          <div v-if="!dataItems.length" class="empty-hint">{{ t("pdfPreview.data.none") }}</div>
          <div v-else-if="!chosenProject.project" class="empty-hint">{{ t("pdfPreview.data.chooseProject") }}</div>
          <p v-else class="server-note">
            <Info :size="12" aria-hidden="true" />
            {{ t("pdfPreview.data.serverNote") }}
          </p>
          <template v-for="entry in chosenProject.project ? dataItems : []" :key="entry.element.uuid">
          <PreviewChartCard
            v-if="entry.kind === 'chart'"
            :chart="entry.element"
            :number="entry.number"
            @edit="editChart(entry.element.uuid ?? '')"
          />
          <section v-else-if="entry.kind === 'table'" class="table-card">
            <div class="card-head">
              <div class="card-title">
                <Table2 :size="14" aria-hidden="true" />
                <strong>{{ entry.binding.tableName }}</strong>
              </div>
              <n-button size="tiny" quaternary @click="editTable(entry.table.uuid ?? '')">
                <template #icon><SquarePen :size="13" /></template>
                {{ t("pdfPreview.tables.edit") }}
              </n-button>
            </div>
            <div class="card-source">
              <Database :size="12" aria-hidden="true" />
              {{ t("reportData.projectSource", { project: chosenProject.project?.name ?? "", source: entry.binding.sourceName }) }}
              <span class="muted">· {{ rowCountText(entry.binding.datasetName) }}</span>
            </div>
            <div class="chips">
              <span class="chip">{{ t("dataTable.panel.columnCount", entry.binding.columns.length) }}</span>
              <span v-for="(f, i) in activeFilters(entry.binding)" :key="`f${i}`" class="chip is-applied">
                <Funnel :size="10" aria-hidden="true" />{{ describeFilter(entry.binding, f, t, locale) }}
              </span>
              <span v-for="(s, i) in describeSorts(entry.binding, t)" :key="`s${i}`" class="chip is-applied">
                <ArrowDownUp :size="10" aria-hidden="true" />{{ s }}
              </span>
            </div>
            <div v-if="tableRows[entry.binding.datasetName]?.failed" class="table-error" role="alert">
              <CircleAlert :size="14" aria-hidden="true" />
              <div>
                <strong>{{ t("pdfPreview.tables.loadFailed") }}</strong>
                <span v-if="tableRows[entry.binding.datasetName]?.error" class="table-error-details" :title="tableRows[entry.binding.datasetName]?.error">
                  {{ tableRows[entry.binding.datasetName]?.error }}
                </span>
              </div>
              <n-button size="tiny" secondary @click="loadRows(entry.binding)">
                <template #icon><RefreshCw :size="12" /></template>
                {{ t("pdfPreview.tryAgain") }}
              </n-button>
            </div>
            <div class="card-grid">
              <DataGrid
                :columns="entry.binding.columns"
                :rows="tableRows[entry.binding.datasetName]?.rows ?? []"
                :look="resolveLook(entry.binding)"
                :highlights="entry.binding.highlights"
                :show-totals="entry.binding.showTotals"
                :totals="tableRows[entry.binding.datasetName]?.totals"
                :loading="tableRows[entry.binding.datasetName]?.loading"
                :failed="tableRows[entry.binding.datasetName]?.failed"
              />
            </div>
          </section>
          </template>
        </div>
      </div>

      <!-- Toggle Button -->
      <button
        class="panel-toggle"
        @click="showTables = !showTables"
        :title="showTables ? t('pdfPreview.editor.hidePanel') : t('pdfPreview.editor.showPanel')"
      >
        <component :is="showTables ? ChevronLeft : ChevronRight" :size="14" />
      </button>

      <!-- PDF Preview -->
      <div class="pdf-panel">
        <!-- Shown once a project is chosen: before that the middle of the window
             asks for it, so the choice never appears twice -->
        <div v-if="chosenProject.project" class="pdf-toolbar">
          <!-- The project the report is made for (kept for this session): switched here -->
          <div class="pdf-project" data-help="preview-project">
            <span class="pdf-project-label">{{ t("pdfPreview.projectLabel") }}</span>
            <ProjectPicker
              :project="chosenProject.project"
              :clear-label="t('pdfPreview.removeProject')"
              @choose="chosenProject.choose"
              @clear="removeProject"
            />
          </div>
          <n-button type="primary" size="small" :disabled="!chosenProject.project" @click="generatePreview" :loading="isGenerating">
            <template #icon><RefreshCw :size="13" /></template>
            {{ t("pdfPreview.generateBtn") }}
          </n-button>
        </div>
        <div class="pdf-stage">
          <iframe v-show="pdfState === 'ready'" ref="iframeRef" class="pdf-iframe" :src="previewUrl"></iframe>
          <!-- No project yet: which one the report is for -->
          <div v-if="pdfState === 'choose'" class="pdf-status" role="status">
            <span class="status-icon is-ask"><FolderKanban :size="22" aria-hidden="true" /></span>
            <strong>{{ t("pdfPreview.chooseTitle") }}</strong>
            <span>{{ t("pdfPreview.chooseHint") }}</span>
            <!-- Picked right here: the PDF is then made for it -->
            <div class="pdf-choose-picker">
              <ProjectPicker :project="chosenProject.project" inline @choose="chosenProject.choose" />
            </div>
          </div>
          <!-- Being made: a page drawn as skeletons -->
          <div v-else-if="pdfState === 'building'" class="pdf-status" role="status">
            <div class="pdf-skeleton-page" aria-hidden="true">
              <SkeletonBlock width="55%" height="16px" />
              <SkeletonBlock width="35%" height="10px" />
              <SkeletonBlock width="100%" height="90px" radius="8px" />
              <SkeletonBlock v-for="w in SKELETON_LINES" :key="w" :width="`${w}%`" height="9px" radius="4px" />
            </div>
            <strong>{{ step === "saving" ? t("pdfPreview.saving") : t("pdfPreview.building") }}</strong>
            <span>{{ step === "saving" ? t("pdfPreview.savingHint") : t("pdfPreview.buildingHint") }}</span>
            <!-- The two steps: the changes saved on the server first, then the PDF -->
            <ol v-if="savesFirst" class="pdf-steps">
              <li :class="step === 'saving' ? 'is-current' : 'is-done'">
                <LoaderCircle v-if="step === 'saving'" :size="14" class="pdf-step-spin" aria-hidden="true" />
                <Check v-else :size="14" aria-hidden="true" />
                {{ step === "saving" ? t("pdfPreview.stepSaving") : t("pdfPreview.stepSaved") }}
              </li>
              <li :class="{ 'is-current': step === 'building' }">
                <LoaderCircle v-if="step === 'building'" :size="14" class="pdf-step-spin" aria-hidden="true" />
                <Circle v-else :size="14" aria-hidden="true" />
                {{ step === "building" ? t("pdfPreview.stepBuilding") : t("pdfPreview.stepBuild") }}
              </li>
            </ol>
          </div>
          <!-- Couldn't be made: what the server said, and Try again -->
          <div v-else-if="pdfState === 'failed'" class="pdf-status is-error" role="alert">
            <span class="status-icon"><CircleAlert :size="22" aria-hidden="true" /></span>
            <strong>{{ t("pdfPreview.failedTitle") }}</strong>
            <span>{{ pdfError ? t("pdfPreview.failedServerSaid") : t("pdfPreview.failedHint") }}</span>
            <code v-if="pdfError" class="error-details">{{ pdfError }}</code>
            <n-button type="primary" size="small" @click="generatePreview">
              <template #icon><RefreshCw :size="13" /></template>
              {{ t("pdfPreview.tryAgain") }}
            </n-button>
          </div>
        </div>
      </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { ArrowDownUp, Check, ChevronLeft, ChevronRight, Circle, CircleAlert, Database, FolderKanban, Funnel, Info, LoaderCircle, RefreshCw, SquarePen, Table2 } from "@lucide/vue";
import BaseModal from "./BaseModal.vue";
import DataGrid from "../common/DataGrid.vue";
import PreviewChartCard from "./PreviewChartCard.vue";
import SkeletonBlock from "../common/SkeletonBlock.vue";
import ProjectPicker from "../common/ProjectPicker.vue";
import { useChosenProjectStore } from "@/stores/chosenProject";
import { ref, computed, watch, onUnmounted, reactive } from "vue";
import { useI18n } from "vue-i18n";
import { NButton } from "naive-ui";
import type { Band, ChartElement, DesignElement, FrameElement } from "../../types";
import type { TableDataBinding } from "@/types/dataSource";
import type { DataRow, TableTotals } from "@/types/dataSource";
import { fetchTableTotals } from "@/queries/dataSourceQueries";
import { ApiError } from "@/services/apiClient";
import { runTemplatePdf } from "../../utils/reportRun";
import type { TemplatePdfRun } from "@/types/reportCatalog";
import { fetchTableRows } from "@/composables/useTableRows";
import { TABLE_ROWS_LIMIT } from "@/constants/reportDataConstants";
import { collectBoundTables } from "@/utils/table/tableDocument";
import { activeFilters, describeFilter, describeSorts } from "@/utils/table/summary";
import { resolveLook } from "@/utils/table/tableThemes";

const { t, locale } = useI18n();

const props = defineProps<{
  visible: boolean;
  // Gets the template ready (charts, barcodes, maps), saves it on the report
  // server and gives the Jmix report to run for the chosen project
  prepare: () => Promise<TemplatePdfRun>;
  // The template is saved before the run (not a default template, which is
  // only run): the popup shows the saving step first
  savesFirst?: boolean;
  bands: Band[];
}>();

const emit = defineEmits<{
  "update:visible": [visible: boolean];
  // Close the preview and open this table's Configure popup
  "edit-table": [uuid: string];
  // Close the preview and open this chart's Set up data popup
  "edit-chart": [uuid: string];
}>();

// The project the report is made for (this session's; a template has none)
const chosenProject = useChosenProjectStore();

const showTables = ref(true);
const isGenerating = ref(false);
const iframeRef = ref<HTMLIFrameElement | null>(null);
const previewUrl = ref<string>("about:blank");
// The PDF: waiting for a project, being made, shown, or couldn't be made
// (with what went wrong)
const pdfState = ref<"choose" | "building" | "ready" | "failed">("building");
// While building: saving the changes on the server, then making the PDF
const step = ref<"saving" | "building">("saving");
const pdfError = ref("");
// The skeleton page's text lines (their widths, in %)
const SKELETON_LINES = [92, 86, 95, 70, 88, 60];
let previewController: AbortController | null = null;

const tables = computed(() =>
  collectBoundTables(props.bands).map((table) => ({ table, binding: table.binding })),
);

// Tables (with data) and charts as they come in the report: band by band,
// then page, top to bottom, left to right (items in boxes at their place)
type DataItem =
  | { kind: "table"; element: DesignElement; table: (typeof tables.value)[number]["table"]; binding: TableDataBinding }
  | { kind: "chart"; element: ChartElement; number: number };

const dataItems = computed<DataItem[]>(() => {
  const items: DataItem[] = [];
  let charts = 0;
  for (const band of props.bands) {
    const found: { element: DesignElement; page: number; y: number; x: number }[] = [];
    const visit = (elements: DesignElement[] | undefined, dx: number, dy: number, page?: number) => {
      for (const el of elements ?? []) {
        const at = { page: (el as any).pageIndex ?? page ?? 0, y: dy + el.y, x: dx + el.x };
        if (el.type === "chart" || (el.type === "table" && (el as any).binding)) found.push({ element: el, ...at });
        if (el.type === "frame") visit((el as FrameElement).elements, at.x, at.y, at.page);
      }
    };
    visit(band.elements, 0, 0);
    found.sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
    for (const { element } of found) {
      if (element.type === "chart") items.push({ kind: "chart", element: element as ChartElement, number: ++charts });
      else {
        const table = tables.value.find((t) => t.table === element);
        if (table) items.push({ kind: "table", element, table: table.table, binding: table.binding });
      }
    }
  }
  return items;
});

// Rows per table, by dataset name (the report reads them by that name)
interface TableRowsState {
  rows: DataRow[];
  totalCount: number;
  totals: TableTotals;
  loading: boolean;
  failed: boolean;
  // What went wrong, as the server said it
  error?: string;
}
const tableRows = reactive<Record<string, TableRowsState>>({});

function rowCountText(datasetName: string): string {
  const state = tableRows[datasetName];
  if (!state || state.loading) return t("dataTable.loading");
  if (state.failed) return t("dataTable.loadFailed");
  if (state.totalCount > state.rows.length) {
    return t("pdfPreview.tables.rowsCapped", { shown: state.rows.length, count: state.totalCount });
  }
  return t("dataTable.config.rowCount", state.rows.length);
}

// The message to show for a failure: the server's own words when it sent some
function errorText(error: unknown): string {
  return error instanceof Error ? error.message.trim() : "";
}

// One table's rows and totals for the chosen project (also its Try again)
async function loadRows(binding: TableDataBinding): Promise<void> {
  const projectId = chosenProject.project?.id;
  if (!projectId) return;
  const state: TableRowsState = { rows: [], totalCount: 0, totals: {}, loading: true, failed: false };
  tableRows[binding.datasetName] = state;
  try {
    const [result, totals] = await Promise.all([
      fetchTableRows(binding, TABLE_ROWS_LIMIT, projectId),
      fetchTableTotals(binding, projectId),
    ]);
    // Another project picked meanwhile: its own rows are on their way
    if (chosenProject.project?.id !== projectId) return;
    tableRows[binding.datasetName] = { ...state, rows: result.rows, totalCount: result.totalCount, totals, loading: false };
  } catch (error) {
    if (chosenProject.project?.id !== projectId) return;
    tableRows[binding.datasetName] = { ...state, loading: false, failed: true, error: errorText(error) };
  }
}

// Every table's rows, fetched side by side; one failing doesn't stop the others
async function loadAllRows(): Promise<void> {
  Object.keys(tableRows).forEach((k) => delete tableRows[k]);
  await Promise.all(tables.value.map(({ binding }) => loadRows(binding)));
}

function setPreviewUrl(url: string) {
  if (previewUrl.value.startsWith("blob:")) {
    URL.revokeObjectURL(previewUrl.value);
  }
  previewUrl.value = url;
}

async function generatePreview() {
  // A newer preview replaces an older one: the older answer is ignored when it
  // arrives (requests are never cancelled, see apiClient)
  previewController?.abort();
  // No project yet: the popup asks for one (the run needs it)
  if (!chosenProject.project) {
    previewController = null;
    isGenerating.value = false;
    pdfState.value = "choose";
    return;
  }
  const projectId = chosenProject.project.id;
  const controller = new AbortController();
  previewController = controller;
  isGenerating.value = true;
  pdfState.value = "building";
  pdfError.value = "";
  step.value = props.savesFirst ? "saving" : "building";

  try {
    // The template made ready and saved, then its Jmix report run on the
    // server for the chosen project
    const run = await props.prepare();
    if (controller.signal.aborted) return;
    step.value = "building";
    const pdf = await runTemplatePdf({ ...run, projectId });
    if (controller.signal.aborted) return;
    setPreviewUrl(URL.createObjectURL(pdf));
    pdfState.value = "ready";
  } catch (error) {
    if ((error as Error).name === "AbortError" || controller.signal.aborted) return;
    // 401 is already handled by apiClient (redirect to login)
    if (error instanceof ApiError && error.status === 401) return;
    // Shown in the PDF area, with the server's own words when it sent some
    console.error("Failed to preview PDF:", error);
    pdfError.value = errorText(error);
    pdfState.value = "failed";
  } finally {
    if (previewController === controller) {
      previewController = null;
      isGenerating.value = false;
    }
  }
}

function editTable(uuid: string) {
  emit("update:visible", false);
  emit("edit-table", uuid);
}

function editChart(uuid: string) {
  emit("update:visible", false);
  emit("edit-chart", uuid);
}

const closeModal = () => {
  emit("update:visible", false);
};

onUnmounted(() => {
  previewController?.abort();
  setPreviewUrl("about:blank");
});

// Opening the preview builds the PDF and, side by side, fetches every
// table's rows for the panel (they are shown here, not sent)
watch(
  () => props.visible,
  (open) => {
    if (!open) {
      previewController?.abort();
      return;
    }
    setPreviewUrl("about:blank");
    generatePreview();
    loadAllRows();
  },
  { immediate: true },
);

// The chosen project removed: back to the question in the middle of the window
function removeProject(): void {
  chosenProject.clear();
  setPreviewUrl("about:blank");
  generatePreview();
}

// Another project picked: the PDF and the side panel's rows are made for it
watch(
  () => chosenProject.project?.id,
  (id, before) => {
    if (!props.visible || !id || id === before) return;
    setPreviewUrl("about:blank");
    generatePreview();
    loadAllRows();
  },
);
</script>

<style scoped>
:deep(.modal-header) {
  padding: 10px 20px;
  border-bottom: 1px solid var(--border-color, #e0e0e0);
  display: flex;
  align-items: center;
  gap: 12px;
}

.pdf-preview-body {
  flex: 1;
  display: flex;
  overflow: hidden;
  height: 100%;
}

.tables-panel {
  width: 440px;
  min-width: 440px;
  border-right: 1px solid var(--border-color, #e0e0e0);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #fafbfc;
}

.tables-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border-color, #e0e0e0);
}

.tables-head h4 {
  margin: 0;
  font-size: 13px;
}

.tables-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}

.server-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0 0 12px;
  font-size: 11px;
  line-height: 1.4;
  color: #6b7280;
}

.server-note svg {
  flex-shrink: 0;
  margin-top: 1px;
}

.table-card {
  margin-bottom: 12px;
  padding: 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #1f2937;
}

.card-source {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 4px 0 8px;
  font-size: 12px;
  color: #374151;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 8px;
  border: 1px solid #e5e7eb;
  border-radius: 999px;
  font-size: 11px;
  color: #374151;
  background: #fff;
}

.chip.is-applied {
  background: #f4f1ff;
  border-color: #ddd6fe;
  color: #5b3ee0;
}

.card-grid {
  max-height: 240px;
  overflow: auto;
  border: 1px solid #eef0f4;
  border-radius: 6px;
}

.muted {
  font-size: 11px;
  color: #9ca3af;
}

.empty-hint {
  color: var(--text-color-3, #999);
  text-align: center;
  padding: 40px 20px;
  font-size: 13px;
}

.panel-toggle {
  width: 18px;
  min-width: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: var(--bg-color, #fafafa);
  border: none;
  border-left: 1px solid var(--border-color, #e0e0e0);
  border-right: 1px solid var(--border-color, #e0e0e0);
  color: var(--text-color-3, #999);
  transition: background 0.2s;
}

.panel-toggle:hover {
  background: var(--hover-color, #f0f0f0);
}

.pdf-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.pdf-toolbar {
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-color, #e0e0e0);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pdf-project {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.pdf-project-label {
  flex-shrink: 0;
  color: #45425a;
  font-size: 12.5px;
  font-weight: 600;
}

.pdf-stage {
  position: relative;
  flex: 1;
  display: flex;
  min-height: 0;
  background: #f6f5fa;
}

.pdf-iframe {
  flex: 1;
  width: 100%;
  border: none;
  background: #fff;
}

.pdf-status {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 24px;
  text-align: center;
  color: #6e6a80;
  font-size: 12.5px;
}

.pdf-status strong {
  color: #1c1b26;
  font-size: 15px;
}

.pdf-steps {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
  text-align: left;
}

.pdf-steps li {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #a19db3;
}

.pdf-steps li.is-current {
  color: #6440f4;
  font-weight: 600;
}

.pdf-steps li.is-done {
  color: #16a34a;
}

.pdf-step-spin {
  animation: pdf-step-spin 0.9s linear infinite;
}

@keyframes pdf-step-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pdf-step-spin {
    animation: none;
  }
}

.pdf-skeleton-page {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(300px, 70%);
  aspect-ratio: 1 / 1.414;
  margin-bottom: 14px;
  padding: 26px 24px;
  border: 1px solid rgba(28, 27, 38, 0.09);
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 6px 18px rgba(23, 20, 44, 0.06);
  box-sizing: border-box;
  text-align: left;
}

.status-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-bottom: 6px;
  border-radius: 50%;
  background: rgba(229, 72, 77, 0.1);
  color: #e5484d;
}

.status-icon.is-ask {
  background: rgba(100, 64, 244, 0.1);
  color: #6440f4;
}

.error-details {
  max-width: min(560px, 90%);
  max-height: 140px;
  margin: 6px 0 10px;
  padding: 8px 12px;
  overflow: auto;
  border: 1px solid rgba(229, 72, 77, 0.25);
  border-radius: 8px;
  background: #fff;
  color: #b4232a;
  font-size: 11.5px;
  text-align: left;
  white-space: pre-wrap;
  word-break: break-word;
}

.table-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 8px;
  padding: 8px 10px;
  border: 1px solid rgba(229, 72, 77, 0.25);
  border-radius: 8px;
  background: rgba(229, 72, 77, 0.06);
  color: #e5484d;
  font-size: 12px;
}

.table-error > svg {
  flex-shrink: 0;
  margin-top: 2px;
}

.table-error > div {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.table-error strong {
  color: #b4232a;
}

.table-error-details {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: #77718a;
  font-size: 11px;
  word-break: break-word;
}
.pdf-choose-picker {
  width: min(420px, 100%);
  margin-top: 10px;
  text-align: left;
}
</style>
