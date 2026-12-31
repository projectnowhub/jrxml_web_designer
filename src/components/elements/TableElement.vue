<template>
  <BaseElement
    :element="element"
    :band-index="bandIndex"
    :element-index="elementIndex"
    :selected-element="selectedElement"
    :selected-elements="selectedElements"
    :is-dragging="isDragging"
    :is-out-of-bounds="isOutOfBounds"
    :parent-frame-index="parentFrameIndex"
    :frame-outset="captionRoom ? { top: captionRoom } : undefined"
    @select="(b, i, multi) => emit('select', b, i, multi, parentFrameIndex)"
    @drag-start="(e, b, i) => emit('dragStart', e, b, i, parentFrameIndex)"
    @resize-start="(e, b, i, _f, dir) => emit('resizeStart', e, b, i, parentFrameIndex, dir)"
    @contextmenu="(e, b, i) => emit('contextmenu', e, b, i, parentFrameIndex)"
    @start-editing="onDoubleClick"
  >
    <TableCaptionBar :element="element" />
    <div
      ref="tableRef"
      class="data-table"
      :class="{ 'is-drop-target': isDropTarget, 'is-line-dragging': draggingLine !== null }"
      :style="{ '--dt-edge': `${EDGE_GRAB_PX / zoomLevel}px` }"
      :data-table-uuid="element.uuid"
      @mousedown.capture="wasSelected = isSelected"
      @dblclick.capture="onTableDoubleClick"
      @dragenter="onDragOver"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="isDropTarget = false"
    >
      <!-- Header -->
      <div class="dt-row" :style="{ height: `${headerHeight}px` }">
        <div
          v-for="(col, i) in displayColumns"
          :key="col.key"
          class="dt-cell"
          :class="{ 'is-placeholder': !binding }"
          :style="cellStyle('header', col, i)"
          @click="chooseColumn(col.key, 'header')"
        >
          {{ col.label }}
        </div>
      </div>

      <!-- Sample rows (the report prints every row) -->
      <template v-if="binding">
        <div
          v-for="(slot, r) in rowSlotsShown"
          :key="r"
          class="dt-row"
          :style="{ height: `${rowHeight}px` }"
        >
          <div
            v-if="slot.kind === 'more'"
            class="dt-cell dt-more"
            :style="cellStyle('row', undefined, 0, r)"
          >
            {{ t("dataTable.moreRows", slot.count) }}
          </div>
          <div
            v-else-if="slot.kind === 'message'"
            class="dt-cell dt-message"
            :style="cellStyle('row', undefined, 0, r)"
          >
            {{ slot.text }}
          </div>
          <template v-else>
            <div
              v-for="(col, i) in binding.columns"
              :key="col.key"
              class="dt-cell"
              :style="cellStyle('row', col, i, r, slot.row)"
              @click="chooseColumn(col.key, 'data')"
            >
              <BarcodeCell
                v-if="tableColumnBarcode(col)"
                :type="tableColumnBarcode(col)!"
                :value="slot.row[col.key]"
                :height="rowHeight"
              />
              <template v-else>{{ formatCellValue(slot.row[col.key], col.type, locale, col.choices) }}</template>
            </div>
          </template>
        </div>

        <!-- Totals: the backend's, over every matching row (the function's name until known) -->
        <div v-if="showTotals" class="dt-row" :style="{ height: `${rowHeight}px` }">
          <div
            v-for="(col, i) in binding.columns"
            :key="col.key"
            class="dt-cell"
            :style="cellStyle('totals', col, i)"
            @click="chooseColumn(col.key, 'total')"
          >
            {{ col.total ? totalText(col) : i === 0 ? t("dataTable.totals.label") : "" }}
          </div>
        </div>
      </template>

      <!-- Empty table: one row and a hint to drop data on it -->
      <template v-else>
        <div class="dt-row" :style="{ height: `${rowHeight}px` }">
          <div
            v-for="(col, i) in displayColumns"
            :key="col.key"
            class="dt-cell is-placeholder"
            :style="cellStyle('row', col, i, 0)"
          ></div>
        </div>
        <div class="dt-drop-hint">
          <DatabaseZap :size="14" aria-hidden="true" />
          <span>{{ t("dataTable.dropHint") }}</span>
        </div>
      </template>

      <!-- While selected: lines to drag, between columns (their widths) and
           under the heading and the sample rows (heading / row height) -->
      <template v-if="isSelected && binding && !isDragging">
        <div
          v-for="(edge, i) in columnEdges"
          :key="`c${i}`"
          class="dt-col-edge"
          :class="{ 'is-active': draggingLine === `c${i}` }"
          :style="{ left: `${edge}px` }"
          :title="draggingLine ? undefined : t('dataTable.dragColumnEdge')"
          @mousedown.stop.prevent="startColumnDrag($event, i)"
          @dblclick.stop.prevent
        />
        <div
          v-for="edge in rowEdges"
          :key="`r${edge.index}`"
          class="dt-row-edge"
          :class="{ 'is-active': draggingLine === `r${edge.index}` }"
          :style="{ top: `${edge.y}px` }"
          :title="draggingLine ? undefined : t(edge.index < 0 ? 'dataTable.dragHeaderEdge' : 'dataTable.dragRowEdge')"
          @mousedown.stop.prevent="startRowDrag($event, edge.index)"
          @dblclick.stop.prevent
        />
      </template>

      <!-- One outline around the chosen column -->
      <div
        v-if="chosenColumnBounds"
        class="dt-column-frame"
        :style="{
          left: `${chosenColumnBounds.left}px`,
          width: `${chosenColumnBounds.width}px`,
        }"
      />
    </div>

    <!-- While selected: the button that opens the data setup (a double-click
         no longer does: adjusting the column / row lines opened it by accident) -->
    <!-- (not on a project list: it shows every item of the list, nothing to set up) -->
    <button
      v-if="isSelected && !isDragging && !binding?.list"
      type="button"
      class="dt-edit-data"
      :style="{ '--caption-room': `${captionRoom}px` }"
      data-help="table-edit-data"
      :title="t('dataTable.editDataHint')"
      @mousedown.stop
      @dblclick.stop
      @click.stop="openDataSetup"
    >
      <DatabaseZap :size="12" :stroke-width="2.2" aria-hidden="true" />
      <span>{{ binding ? t("dataTable.panel.editData") : t("dataTable.setUpData") }}</span>
    </button>
  </BaseElement>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { DatabaseZap } from "@lucide/vue";
import BaseElement from "./BaseElement.vue";
import TableCaptionBar from "./TableCaptionBar.vue";
import { captionSpace } from "@/utils/table/tableCaption";
import BarcodeCell from "@/components/common/BarcodeCell.vue";
import { tableColumnBarcode } from "@/utils/barcode/barcodeTypes";
import { useTableRows } from "@/composables/useTableRows";
import {
  CANVAS_SAMPLE_ROWS,
  MAX_TABLE_ROW_SIZE,
  MIN_TABLE_ROW_SIZE,
  PLACEHOLDER_COLUMN_COUNT,
  TABLE_HEADER_HEIGHT,
  TABLE_ROW_HEIGHT,
  lookAlignFor,
  formatCellValue,
  hasTotalsRow,
  rowSlots,
} from "@/utils/table/dataTable";
import { distributeColumnWidths, MIN_TABLE_COLUMN_WIDTH } from "@/utils/table/dataBinding";
import { lookPartStyles, resolveLook, rowColorAt, tableCellCss, type TableStylePart } from "@/utils/table/tableThemes";
import { isDataSourceDrag } from "@/utils/table/dataDrag";
import { columnPartLook, partLookCss } from "@/utils/table/columnLook";
import { useSelectionStore } from "@/stores/selection";
import { useReportStore } from "@/stores/report";
import { useEditorStore } from "@/stores/editor";
import { storeToRefs } from "pinia";
import notification from "@/utils/notification";
import type { SelectedElementInfo, TableElement } from "@/types";
import type { DataRow, TableColumnBinding } from "@/types/dataSource";

const props = defineProps<{
  element: TableElement;
  bandIndex: number;
  elementIndex: number;
  selectedElement: SelectedElementInfo | null;
  selectedElements?: { bandIndex: number; elementIndex: number; parentFrameIndex?: number }[];
  isDragging?: boolean;
  isOutOfBounds?: boolean;
  parentFrameIndex?: number;
}>();

const emit = defineEmits<{
  select: [bandIndex: number, elementIndex: number, isMultiSelect?: boolean, parentFrameIndex?: number];
  dragStart: [event: MouseEvent, bandIndex: number, elementIndex: number, parentFrameIndex?: number];
  resizeStart: [event: MouseEvent, bandIndex: number, elementIndex: number, parentFrameIndex?: number, direction?: string];
  contextmenu: [event: MouseEvent, bandIndex: number, elementIndex: number, parentFrameIndex?: number];
  startEditing: [bandIndex: number, elementIndex: number, parentFrameIndex?: number];
}>();

const { t, locale } = useI18n();

const binding = computed(() => props.element.binding);
// The room its title takes above it (the selection frame goes around it too)
const captionRoom = computed(() => captionSpace(props.element));
const headerHeight = computed(() => props.element.headerHeight ?? TABLE_HEADER_HEIGHT);
const rowHeight = computed(() => props.element.rowHeight ?? TABLE_ROW_HEIGHT);
const showTotals = computed(() => hasTotalsRow(binding.value));

const { rows, totalCount, loading, failed } = useTableRows(
  toRef(() => binding.value),
  CANVAS_SAMPLE_ROWS,
);

// A total is worked out in the PDF over the chosen project's rows: the canvas
// names the function ("Sum"), never a total of sample rows
const totalText = (col: TableColumnBinding): string => t(`dataTable.totals.${col.total}`);

type PreviewColumn = Pick<TableColumnBinding, "key" | "label" | "width" | "type">;

const displayColumns = computed<PreviewColumn[]>(() => {
  if (binding.value) return binding.value.columns;
  const widths = distributeColumnWidths(PLACEHOLDER_COLUMN_COUNT, props.element.width);
  return widths.map((width, i) => ({
    key: `placeholder-${i}`,
    label: t("dataTable.placeholderColumn", { n: i + 1 }),
    width,
    type: "text",
  }));
});

type Slot =
  | { kind: "row"; row: DataRow }
  | { kind: "more"; count: number }
  | { kind: "message"; text: string };

// Fill the table's height with sample rows (the first rows of every
// project's: a template has no project); the last slot says how many more
// rows match (every project's; the PDF prints the chosen project's)
const rowSlotsShown = computed<Slot[]>(() => {
  const slots = rowSlots(props.element);
  if (loading.value && !rows.value.length) return [{ kind: "message", text: t("dataTable.loading") }];
  if (failed.value) return [{ kind: "message", text: t("dataTable.loadFailed") }];
  if (!rows.value.length) return [{ kind: "message", text: t("dataTable.noRows") }];
  const printed = totalCount.value;
  const fits = printed <= slots ? printed : slots - 1;
  const shown: Slot[] = rows.value.slice(0, fits).map((row) => ({ kind: "row", row }));
  if (printed > fits) shown.push({ kind: "more", count: printed - fits });
  return shown;
});

// A project-data table is only as tall as its rows (up to the sample rows the
// page shows): the PDF prints them all, so height beyond them would be empty
// space that never prints. Dragging it taller springs back when the drag
// ends; shorter (fewer sample rows) stays.
const editor = useEditorStore();
const contentHeight = computed(() => {
  const shownRows = Math.min(Math.max(totalCount.value, 1), CANVAS_SAMPLE_ROWS);
  return headerHeight.value + shownRows * rowHeight.value + (showTotals.value ? rowHeight.value : 0);
});
watch(
  [contentHeight, () => props.element.height, () => editor.isDraggingOrResizing, loading, failed],
  () => {
    if (!binding.value || loading.value || failed.value || editor.isDraggingOrResizing) return;
    if (props.element.height > contentHeight.value + 0.5) {
      props.element.height = contentHeight.value;
      useReportStore().updateJrxml();
    }
  },
  { immediate: true },
);

const look = computed(() => resolveLook(binding.value));
const partStyles = computed(() => lookPartStyles(look.value));

function cellStyle(part: TableStylePart, col: PreviewColumn | undefined, index: number, rowIndex = 0, row?: DataRow) {
  const css: Record<string, string> = tableCellCss(partStyles.value[part], part === "row" ? rowColorAt(look.value, rowIndex) : undefined);
  const bCol = col && binding.value ? (col as TableColumnBinding) : undefined;
  // The column's own look (body cells: with the highlight rules on this row)
  const own = bCol && binding.value ? columnPartLook(binding.value, bCol, part, row ?? null) : undefined;
  Object.assign(css, partLookCss(own));
  // The column's own alignment, else the whole table's (lookAlignFor)
  const align = own?.align ?? (col ? lookAlignFor(look.value, part, col as TableColumnBinding) : undefined);
  if (align) css.justifyContent = { Left: "flex-start", Center: "center", Right: "flex-end" }[align];

  if (col) {
    css.width = `${col.width}px`;
  } else {
    css.flex = "1";
  }
  // Neighbouring cells share one border line
  if (index > 0) css.borderLeft = "none";
  return css;
}

// A click on a column of the selected table chooses it: its look in the panel
const { tableColumn } = storeToRefs(useSelectionStore());
const isSelected = computed(() => !!props.element.uuid && props.selectedElement?.uuid === props.element.uuid);
// Selected before this press: the first click selects the table, the next one a column
const wasSelected = ref(false);
const chosenColumnBounds = computed(() => {
  if (!isSelected.value || !tableColumn.value || tableColumn.value.uuid !== props.element.uuid) return null;
  const key = tableColumn.value.key;
  let left = 0;
  for (const col of displayColumns.value) {
    if (col.key === key) return { left, width: col.width };
    left += col.width;
  }
  return null;
});

function chooseColumn(key: string, part: "header" | "data" | "total" = "data") {
  if (!binding.value || !wasSelected.value || !props.element.uuid) return;
  tableColumn.value = { uuid: props.element.uuid, key, part };
}

// ---- Dragging column and row lines ---------------------------------------------

const report = useReportStore();

// Where the lines between columns are (px from the table's left)
const columnEdges = computed(() => {
  const edges: number[] = [];
  let left = 0;
  (binding.value?.columns ?? []).slice(0, -1).forEach((col) => edges.push((left += col.width)));
  return edges;
});

// The line under the heading (index -1) and under each sample row shown. Not
// the table's bottom edge: that is the table's own resize handle (every row
// taller or shorter together), and two grips on one line fought each other.
const rowEdges = computed(() => {
  const edges = [{ index: -1, y: headerHeight.value }];
  rowSlotsShown.value.forEach((_, k) => edges.push({ index: k, y: headerHeight.value + (k + 1) * rowHeight.value }));
  return edges.filter((edge) => edge.y < props.element.height - EDGE_GRAB_PX / zoomLevel.value);
});

// The grab strip of a line: the same size on screen at any zoom
const EDGE_GRAB_PX = 12;
const { zoomLevel } = storeToRefs(useEditorStore());

// The line being dragged (kept highlighted while the pointer is off it)
const draggingLine = ref<string | null>(null);
// When a line drag last ended: a second press on a line soon after (adjusting
// it twice) is not a double-click that opens the table's data setup
let lineDragEndedAt = 0;
const LINE_DOUBLE_CLICK_GUARD_MS = 600;
function onTableDoubleClick(event: MouseEvent) {
  const onLine = (event.target as HTMLElement | null)?.closest?.(".dt-col-edge, .dt-row-edge");
  if (onLine || draggingLine.value || Date.now() - lineDragEndedAt < LINE_DOUBLE_CLICK_GUARD_MS) {
    event.stopPropagation();
    event.preventDefault();
  }
}

// How many canvas pixels one design pixel takes (the page's zoom)
const tableRef = ref<HTMLElement | null>(null);
const scale = () => {
  const width = tableRef.value?.getBoundingClientRect().width ?? 0;
  return width > 0 && props.element.width > 0 ? width / props.element.width : 1;
};

let stopDrag: (() => void) | null = null;
onBeforeUnmount(() => stopDrag?.());

function track(line: string, onMove: (e: MouseEvent) => void) {
  draggingLine.value = line;
  const onUp = () => {
    stopDrag?.();
    report.updateJrxml();
  };
  stopDrag = () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    draggingLine.value = null;
    lineDragEndedAt = Date.now();
    stopDrag = null;
  };
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

// The two columns next to the line share their width, so the table keeps its width
function startColumnDrag(event: MouseEvent, index: number) {
  const columns = binding.value?.columns;
  const left = columns?.[index];
  const right = columns?.[index + 1];
  if (!left || !right) return;
  report.saveStateToHistory();
  const zoom = scale();
  const startX = event.clientX;
  const startLeft = left.width;
  const pair = left.width + right.width;
  track(`c${index}`, (e) => {
    const width = Math.round(startLeft + (e.clientX - startX) / zoom);
    left.width = Math.min(pair - MIN_TABLE_COLUMN_WIDTH, Math.max(MIN_TABLE_COLUMN_WIDTH, width));
    right.width = pair - left.width;
  });
}

// The heading's height, or (any body row's line) the one height all rows share;
// the line follows the pointer, and the table keeps its number of sample rows
function startRowDrag(event: MouseEvent, index: number) {
  const table = props.element;
  report.saveStateToHistory();
  const zoom = scale();
  const startY = event.clientY;
  const slots = rowSlots(table);
  const startHeader = headerHeight.value;
  const startRow = rowHeight.value;
  track(`r${index}`, (e) => {
    const delta = (e.clientY - startY) / zoom;
    const clamp = (value: number) => Math.round(Math.min(MAX_TABLE_ROW_SIZE, Math.max(MIN_TABLE_ROW_SIZE, value)));
    if (index < 0) table.headerHeight = clamp(startHeader + delta);
    else table.rowHeight = clamp(startRow + delta / (index + 1));
    const header = table.headerHeight ?? TABLE_HEADER_HEIGHT;
    const row = table.rowHeight ?? TABLE_ROW_HEIGHT;
    table.height = header + slots * row + (showTotals.value ? row : 0);
  });
}

// The data setup opens from the Edit data button (and Basic Settings), not on
// a double-click: one while adjusting a line opened it by accident
function openDataSetup() {
  emit("startEditing", props.bandIndex, props.elementIndex, props.parentFrameIndex);
}
function onDoubleClick() {
  // A project list has no setup: what it shows is said instead
  if (binding.value?.list) emit("startEditing", props.bandIndex, props.elementIndex, props.parentFrameIndex);
  else notification.info(t("dataTable.useEditButton"));
}

// Highlight while a data source is dragged over this table
const isDropTarget = ref(false);
function onDragOver(event: DragEvent) {
  if (!isDataSourceDrag(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  isDropTarget.value = true;
}
function onDragLeave(event: DragEvent) {
  const next = event.relatedTarget as Node | null;
  if (!next || !(event.currentTarget as HTMLElement).contains(next)) isDropTarget.value = false;
}
</script>

<style scoped>
.data-table {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  font-family: inherit;
  background: #fff;
}

.data-table.is-drop-target {
  outline: 2px dashed #6440f4;
  outline-offset: 2px;
}

.data-table.is-drop-target::after {
  content: "";
  position: absolute;
  inset: 0;
  background: rgba(100, 64, 244, 0.08);
  pointer-events: none;
}

.dt-row {
  display: flex;
  box-sizing: border-box;
}

/* Every row after the first shares the line above it */
.dt-row + .dt-row .dt-cell {
  border-top: none !important;
}

/* Lines to drag (shown while the table is selected): a grab strip of the
   same size on screen at any zoom (--dt-edge), the line in its middle */
.dt-col-edge,
.dt-row-edge {
  position: absolute;
  z-index: 3;
}

.dt-col-edge {
  top: 0;
  bottom: 0;
  width: var(--dt-edge, 12px);
  transform: translateX(-50%);
  cursor: col-resize;
}

.dt-row-edge {
  left: 0;
  right: 0;
  height: var(--dt-edge, 12px);
  transform: translateY(-50%);
  cursor: row-resize;
}

.dt-col-edge::after,
.dt-row-edge::after {
  content: "";
  position: absolute;
  background: rgba(100, 64, 244, 0.3);
  transition: background 0.12s ease;
}

.dt-col-edge::after {
  top: 0;
  bottom: 0;
  left: 50%;
  width: calc(var(--dt-edge, 12px) / 12);
  transform: translateX(-50%);
}

.dt-row-edge::after {
  left: 0;
  right: 0;
  top: 50%;
  height: calc(var(--dt-edge, 12px) / 12);
  transform: translateY(-50%);
}

.dt-col-edge:hover::after,
.dt-col-edge.is-active::after {
  width: calc(var(--dt-edge, 12px) / 4);
  background: #6440f4;
}

.dt-row-edge:hover::after,
.dt-row-edge.is-active::after {
  height: calc(var(--dt-edge, 12px) / 4);
  background: #6440f4;
}

/* While a line is dragged the others step back */
.data-table.is-line-dragging .dt-col-edge:not(.is-active),
.data-table.is-line-dragging .dt-row-edge:not(.is-active) {
  pointer-events: none;
  opacity: 0;
}

/* Above the selection frame's top right corner, the same size on screen at
   any zoom (like the handles) */
.dt-edit-data {
  --hs: var(--handle-scale, 1);
  position: absolute;
  bottom: calc(100% + 16px * var(--hs) + var(--caption-room, 0px));
  right: calc(-10px * var(--hs));
  z-index: 70;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 10px;
  /* Soft Lavender, as the Preview PDF button; the app's font, never the page's */
  border: 1px solid #7257c7;
  border-radius: 999px;
  background: #7257c7;
  color: #ffffff;
  font-family: var(--app-font);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(114, 87, 199, 0.3);
  transform: scale(var(--hs));
  transform-origin: bottom right;
  transition: background 0.12s ease;
}

.dt-edit-data:hover {
  border-color: #634ab3;
  background: #634ab3;
}

.dt-column-frame {
  position: absolute;
  top: 0;
  bottom: 0;
  border: 2px solid #6440f4;
  background: rgba(100, 64, 244, 0.08);
  pointer-events: none;
  box-sizing: border-box;
  z-index: 2;
}

.dt-cell {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  /* Exactly its column's width in every row (shrinking would give the
     heading and the rows different column lines) */
  flex: 0 0 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  line-height: 1.2;
}

.dt-cell.is-placeholder {
  opacity: 0.55;
}

.dt-more,
.dt-message {
  justify-content: center;
  font-style: italic;
  opacity: 0.75;
}

.dt-drop-hint {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  color: #6440f4;
  background: rgba(255, 255, 255, 0.55);
  pointer-events: none;
}
</style>
