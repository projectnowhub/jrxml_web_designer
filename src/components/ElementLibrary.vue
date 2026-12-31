<template>
  <div class="element-library">
    <!-- Two tabs, like the right panel's: the elements, and the project's fields -->
    <div class="library-header">
      <PanelTabs v-model="leftPanelTab" :tabs="libraryTabs" />
      <!-- e.g. the panel's collapse button -->
      <slot name="header-actions"></slot>
    </div>

    <div class="library-body">
    <!-- Basic element library -->
    <div v-show="leftPanelTab === 'elements'" class="element-list-container">
      <div
        v-for="(categoryElements, categoryKey) in groupedElements"
        :key="categoryKey"
        v-show="categoryElements.length > 0"
        class="element-category"
      >
        <div class="category-header" @click="toggleCategory(categoryKey)">
          <span class="category-title">{{ categoryLabels[categoryKey] || categoryKey }}</span>
          <ChevronDown
            class="category-arrow"
            :class="{ 'is-closed': !expandedCategories[categoryKey] }"
            :size="14"
          />
        </div>
        <Collapse>
        <div v-if="expandedCategories[categoryKey]" class="category-body">
        <template v-for="section in sectionsOf(categoryElements)" :key="section.group">
        <div v-if="section.group" class="element-group-title">
          {{ t(`elementLibrary.presetGroups.${section.group}`) }}
        </div>
        <div class="element-list" :class="{ 'has-previews': categoryKey === 'frames' }">
          <div
            v-for="element in section.elements"
            :key="element.type"
            class="element-item"
            :data-tile="element.type"
            :class="{
              'is-added': isUnavailable(element.type),
              'is-open': tileMenu?.type === element.type,
              'has-preview': !!presetPreviews[element.type],
            }"
            :draggable="!isUnavailable(element.type)"
            :aria-haspopup="hasTileMenu(element.type) || isUnavailable(element.type) ? 'dialog' : undefined"
            @dragstart="handleDragStart($event, element)"
            @click="handleTileClick($event, element)"
            @mouseenter="showTileCard($event, element)"
            @mouseleave="hideTileCard"
          >
            <!-- Element Presets: the preset itself, drawn small -->
            <ElementPreview
              v-if="presetPreviews[element.type]"
              class="element-preview-thumb"
              :elements="presetPreviews[element.type]!"
              :id-prefix="`tile-${element.type}`"
              :pad="6"
              fit-height
            />
            <span v-else class="element-icon">
              <component
                :is="getElementIconComponent(element.type)"
                v-if="getElementIconComponent(element.type)"
              />
              <template v-else>{{ getElementIcon(element.type) }}</template>
            </span>
            <span class="element-name">{{ t(tileNameOf(element)) }}</span>
            <!-- One per template and already there: a click offers Edit / Remove -->
            <span v-if="isUnavailable(element.type)" class="added-badge">
              <Check :size="10" :stroke-width="3" aria-hidden="true" />
              {{ t("elementLibrary.added.badge") }}
            </span>
          </div>
        </div>
        </template>
        </div>
        </Collapse>
      </div>
    </div>

    <!-- Report Data: the project's fields (sample values), lists and tables -->
    <div v-show="leftPanelTab === 'fields'" class="data-fields-section" data-help="project-fields">
      <ReportDataPanel
        :bands="bands as Band[]"
        @add-chart="(source) => emit('add-chart-from-source', source)"
      />
    </div>
    </div>

    <!-- Hovering a tile: what it is and how to add it (Help) -->
    <Teleport to="body">
      <div
        v-if="tileCard && !tileMenu"
        ref="tileCardRef"
        class="tile-card"
        role="tooltip"
        :style="{ left: tileCard.x + 'px', top: tileCard.y + 'px' }"
      >
        <strong class="tile-card-name">{{ tileCard.name }}</strong>
        <span v-if="tileCard.text" class="tile-card-text">{{ tileCard.text }}</span>
        <span v-if="tileCard.how" class="tile-card-how">
          <MousePointerClick :size="13" :stroke-width="2.25" aria-hidden="true" />
          {{ tileCard.how }}
        </span>
      </div>
    </Teleport>

    <!-- Page Number tile: where on the page to put it; Chart / Barcode tile: which type -->
    <Teleport to="body">
      <div
        v-if="tileMenu"
        ref="tileMenuRef"
        class="tile-menu"
        :class="{ 'is-chart': tileMenu.type === 'chart', 'is-barcode': tileMenu.type === 'barcode' }"
        role="dialog"
        :aria-label="tileMenuLabel"
        :style="{ left: tileMenu.x + 'px', top: tileMenu.y + 'px' }"
      >
        <!-- Page Border / Watermark / Table of Contents already on the template: edit or remove it -->
        <template v-if="isAddedMenu(tileMenu.type)">
          <div class="tile-menu-title">{{ t(`elementLibrary.added.${addedKey(tileMenu.type)}.title`) }}</div>
          <div class="table-kind-options">
            <button type="button" class="table-kind-option" @click="chooseAddedAction('edit')">
              <PencilLine :size="18" :stroke-width="1.75" aria-hidden="true" />
              <span class="table-kind-text">
                <span class="table-kind-name">{{ t(`elementLibrary.added.${addedKey(tileMenu.type)}.edit`) }}</span>
                <span class="table-kind-desc">{{ t(`elementLibrary.added.${addedKey(tileMenu.type)}.editDesc`) }}</span>
              </span>
            </button>
            <button type="button" class="table-kind-option is-remove" @click="chooseAddedAction('remove')">
              <Trash2 :size="18" :stroke-width="1.75" aria-hidden="true" />
              <span class="table-kind-text">
                <span class="table-kind-name">{{ t(`elementLibrary.added.${addedKey(tileMenu.type)}.remove`) }}</span>
                <span class="table-kind-desc">{{ t(`elementLibrary.added.${addedKey(tileMenu.type)}.removeDesc`) }}</span>
              </span>
            </button>
          </div>
        </template>
        <template v-else-if="tileMenu.type === PAGE_NUMBER_TYPE">
          <div class="tile-menu-title">{{ t("pagination.choosePosition") }}</div>
          <div class="page-number-menu-options">
            <button
              v-for="position in PAGINATION_POSITIONS"
              :key="position.id"
              type="button"
              class="page-number-option"
              @click="choosePageNumberPosition(position.id)"
            >
              <span class="page-thumb" aria-hidden="true">
                <span class="page-thumb-lines" />
                <span
                  class="page-thumb-number"
                  :class="[
                    position.edge === 'top' ? 'is-top' : 'is-bottom',
                    position.align === 'Center' ? 'is-center' : 'is-right',
                  ]"
                />
              </span>
              <span>{{ t(`pagination.positions.${position.id}`) }}</span>
            </button>
          </div>
          <div class="tile-menu-hint">{{ t("pagination.dragHint") }}</div>
        </template>
        <template v-else-if="tileMenu.type === 'table'">
          <div class="tile-menu-title">{{ t("customTable.chooseKind") }}</div>
          <div class="table-kind-options">
            <button
              v-for="kind in TABLE_KINDS"
              :key="kind.value"
              type="button"
              class="table-kind-option"
              @click="chooseTableKind(kind.value)"
            >
              <component :is="kind.icon" :size="18" :stroke-width="1.75" aria-hidden="true" />
              <span class="table-kind-text">
                <span class="table-kind-name">{{ t(kind.labelKey) }}</span>
                <span class="table-kind-desc">{{ t(kind.descKey) }}</span>
              </span>
            </button>
          </div>
          <div class="tile-menu-hint">{{ t("customTable.dragHint") }}</div>
        </template>
        <template v-else-if="tileMenu.type === 'image'">
          <div class="tile-menu-title">{{ t("pictureChooser.tile.chooseKind") }}</div>
          <div class="table-kind-options">
            <button
              v-for="kind in IMAGE_KINDS"
              :key="kind.value"
              type="button"
              class="table-kind-option"
              @click="chooseImageKind(kind.value)"
            >
              <component :is="kind.icon" :size="18" :stroke-width="1.75" aria-hidden="true" />
              <span class="table-kind-text">
                <span class="table-kind-name">{{ t(kind.labelKey) }}</span>
                <span class="table-kind-desc">{{ t(kind.descKey) }}</span>
              </span>
            </button>
          </div>
          <div class="tile-menu-hint">{{ t("pictureChooser.tile.dragHint") }}</div>
        </template>
        <template v-else-if="tileMenu.type === 'barcode'">
          <div class="tile-menu-title">{{ t("barcode.chooseType") }}</div>
          <div v-for="group in BARCODE_GROUPS" :key="group" class="chart-menu-group">
            <div class="chart-menu-group-title">{{ t(`barcode.groups.${group}`) }}</div>
            <div class="barcode-menu-options">
              <button
                v-for="code in barcodeTypesInGroup(group)"
                :key="code.type"
                type="button"
                class="barcode-option"
                :title="t(`barcode.uses.${code.type}`)"
                @click="chooseBarcodeType(code.type)"
              >
                <span class="barcode-option-sample" :class="`is-${code.kind}`" aria-hidden="true">
                  <img v-if="barcodeSamples[code.type]" :src="barcodeSamples[code.type]!.uri" alt="" draggable="false" />
                </span>
                <span class="barcode-option-name">{{ t(`barcode.types.${code.type}`) }}</span>
              </button>
            </div>
          </div>
          <div class="tile-menu-hint">{{ t("barcode.dragHint") }}</div>
        </template>
        <template v-else>
          <div class="tile-menu-title">{{ t("chart.chooseType") }}</div>
          <div v-for="group in CHART_GROUPS" :key="group" class="chart-menu-group">
            <div class="chart-menu-group-title">{{ t(`chart.groups.${group}`) }}</div>
            <div class="chart-menu-options">
              <button
                v-for="chart in chartTypesInGroup(group)"
                :key="chart.type"
                type="button"
                class="chart-option"
                @click="chooseChartType(chart.type)"
              >
                <component :is="CHART_TYPE_ICONS[chart.type]" :size="16" :stroke-width="1.75" aria-hidden="true" />
                <span>{{ t(`chart.types.${chart.type}`) }}</span>
              </button>
            </div>
          </div>
          <div class="tile-menu-hint">{{ t("chart.dragHint") }}</div>
        </template>
      </div>
    </Teleport>

  </div>
</template>

<script setup lang="ts">
import Collapse from "./common/Collapse.vue";
import { SHOW_CHARTS, SHOW_LOCATION, SHOW_IMAGE_ELEMENT } from "@/config/appEnvironment";
import { storeToRefs } from "pinia";
import { useReportStore } from "@/stores/report";
import { useHelpStore } from "@/stores/help";
import { ref, computed, nextTick, onBeforeUnmount } from "vue";
import { useI18n } from "vue-i18n";
import { NButton } from "naive-ui";
import {
  Check,
  ChevronDown,
  Database,
  Images,
  MousePointerClick,
  Shapes,
  PencilLine,
  Trash2,
  Upload,
} from "@lucide/vue";
import ReportDataPanel from "./designer/ReportDataPanel.vue";
import PanelTabs from "./common/PanelTabs.vue";
import { useEditorStore } from "@/stores/editor";
import ElementPreview from "./common/ElementPreview.vue";
import { ElementRegistry } from "./elements/ElementRegistry";
import { buildFrameTemplate, findPageBorder, isFrameTemplateType, PAGE_BORDER_TYPE } from "../utils/framePresets";
import { findWatermark, WATERMARK_TYPE } from "../utils/watermark/watermarkElement";
import { buildReportPart, CONTENTS_TILE_TYPE, isReportPartType } from "../utils/reportParts";
import { findTableOfContents } from "../utils/headingSync";
import { isContentsDesignType, isCoverDesignType } from "../utils/pageDesigns";
import {
  PAGE_NUMBER_TYPE,
  PAGINATION_POSITIONS,
  type PaginationPosition,
} from "../utils/paginationPresets";
import type {
  Band,
  DesignElement,
  ReportField,
  ReportParameter,
  ReportVariable,
} from "../types";
import type { ChartType, ReportSourceRef } from "../types/dataSource";
import { CHART_GROUPS, chartTypesInGroup } from "../utils/chart/chartTypes";
import { BARCODE_GROUPS, BARCODE_TYPES, barcodeTypesInGroup, type BarcodeType } from "../utils/barcode/barcodeTypes";
import { barcodeSamplePicture, type BarcodePicture } from "../utils/barcode/barcodeImage";
import { CHART_TYPE_ICONS } from "./elements/chartIcons";
import { containsPicture, getElementIcon, getElementIconComponent } from "../utils/elementUtils";

const { t, te } = useI18n();


// Define component props
interface Props {
  elements: Array<{ type: string; name: string }>;
}

// Define component events
interface Emits {
  (e: "drag-start", event: DragEvent, element: any): void;
  (e: "add-element", element: any): void;
  (e: "insert-page-number", position: PaginationPosition): void;
  (e: "insert-chart", chartType: ChartType): void;
  // A Report Data table's chart icon clicked: a chart set up from it
  (e: "add-chart-from-source", source: ReportSourceRef): void;
  (e: "insert-barcode", barcodeType: BarcodeType): void;
  (e: "insert-table", kind: "typed" | "data"): void;
  // The Image tile: a picture from the project's photos or the computer
  (e: "insert-image", from: "photos" | "computer"): void;
  // The Page Border / Watermark / Table of Contents already on the template: select it / remove it
  (e: "edit-existing", type: string): void;
  (e: "remove-existing", type: string): void;
}

// Use default values
const props = withDefaults(defineProps<Props>(), {
  elements: () => [],
});

// Report, selection and editor state come from the stores
const reportStore = useReportStore();
const helpStore = useHelpStore();
const { reportFields, reportParameters, reportVariables, bands } = storeToRefs(reportStore);
const { leftPanelTab } = storeToRefs(useEditorStore());
const libraryTabs = computed(() => [
  { id: "elements", label: t("elementLibrary.tabElements"), icon: Shapes },
  { id: "fields", label: t("reportData.title"), icon: Database },
]);

const emit = defineEmits<Emits>();

// Element group expanded state
const expandedCategories = ref<Record<string, boolean>>({
  basic: true,
  frames: true,
  composite: true,
});
const toggleCategory = (key: string) => {
  expandedCategories.value[key] = !expandedCategories.value[key];
};

const categoryLabels = computed<Record<string, string>>(() => ({
  basic: t("elementLibrary.basicElements"),
  frames: t("elementLibrary.frameElements"),
  composite: t("elementLibrary.compositeElements"),
}));

// Tiles hidden for now (config/appEnvironment.ts); their elements still work
// where they already are (cover designs' photos, opened templates)
const HIDDEN_TILES = new Set<string>([
  ...(SHOW_IMAGE_ELEMENT ? [] : ["image"]),
  ...(SHOW_CHARTS ? [] : ["chart"]),
  ...(SHOW_LOCATION ? [] : ["location"]),
]);

// A preset holding a picture (Photo Box, the Page Footer's logo spot), hidden
// while pictures are (SHOW_IMAGE_ELEMENT)
function presetHasPicture(type: string): boolean {
  if (SHOW_IMAGE_ELEMENT) return false;
  const ctx = { availableWidth: PREVIEW_BUILD_WIDTH, availableHeight: 500, t };
  if (isFrameTemplateType(type)) return containsPicture([buildFrameTemplate(type, ctx)]);
  if (isReportPartType(type)) return containsPicture([buildReportPart(type, ctx)]);
  return false;
}

// The tile's own short name when it has one ("Contents"), else the element's name
const tileNameOf = (element: { type: string; name: string }): string =>
  ElementRegistry.getInstance().getElementConfig(element.type)?.tileName ?? element.name;

const groupedElements = computed(() => {
  const registry = ElementRegistry.getInstance();
  const categories: Record<string, any[]> = { basic: [], composite: [], frames: [] };
  for (const element of props.elements) {
    const config = registry.getElementConfig(element.type);
    const category = config?.category || "basic";
    if (category === "hidden" || HIDDEN_TILES.has(element.type)) continue;
    if (category === "frames" && presetHasPicture(element.type)) continue;
    if (!categories[category]) categories[category] = [];
    categories[category].push(element);
  }
  return categories;
});

// A category's tiles split by their sub-group (Element Presets: Boxes, Header &
// Footer...), in registration order; tiles without a group form one untitled list
const sectionsOf = (elements: any[]): { group: string; elements: any[] }[] => {
  const registry = ElementRegistry.getInstance();
  const sections: { group: string; elements: any[] }[] = [];
  for (const element of elements) {
    const group = registry.getElementConfig(element.type)?.group ?? "";
    let section = sections.find((s) => s.group === group);
    if (!section) sections.push((section = { group, elements: [] }));
    section.elements.push(element);
  }
  return sections;
};

// Element Presets tiles show the preset itself, built by the library's own
// builders (as the help pages' pictures) at about an A4 page's width; built again
// when the language changes
const PREVIEW_BUILD_WIDTH = 480;
const presetPreviews = computed<Record<string, DesignElement[] | undefined>>(() => {
  const ctx = { availableWidth: PREVIEW_BUILD_WIDTH, availableHeight: 500, t };
  const previews: Record<string, DesignElement[] | undefined> = {};
  for (const element of groupedElements.value.frames ?? []) {
    const type: string = element.type;
    if (isFrameTemplateType(type)) previews[type] = [buildFrameTemplate(type, ctx)];
    else if (isReportPartType(type)) previews[type] = [buildReportPart(type, ctx)];
  }
  return previews;
});

// List of allowed field types
const allowedFieldTypes = computed(() => [
  { label: t("fieldManagement.fieldTypes.string"), value: "java.lang.String" },
  {
    label: t("fieldManagement.fieldTypes.integer"),
    value: "java.lang.Integer",
  },
  { label: t("fieldManagement.fieldTypes.long"), value: "java.lang.Long" },
  { label: t("fieldManagement.fieldTypes.float"), value: "java.lang.Float" },
  { label: t("fieldManagement.fieldTypes.double"), value: "java.lang.Double" },
  {
    label: t("fieldManagement.fieldTypes.boolean"),
    value: "java.lang.Boolean",
  },
  { label: t("fieldManagement.fieldTypes.date"), value: "java.util.Date" },
  {
    label: t("fieldManagement.fieldTypes.timestamp"),
    value: "java.sql.Timestamp",
  },
  { label: t("fieldManagement.fieldTypes.byteArray"), value: "byte[]" },
]);

// Get the localized field type name
function getFieldTypeName(className: string): string {
  const fieldType = allowedFieldTypes.value.find((type) => type.value === className);
  return fieldType ? fieldType.label : className;
}

// Only one page border, one watermark and one Table of Contents per template:
// once there is one, its tile can't be dragged and shows "Added"; a click
// offers Edit (select it) and Remove
const hasPageBorder = computed(() => findPageBorder(bands.value) !== null);
const hasWatermark = computed(() => findWatermark(bands.value) !== null);
const hasContents = computed(() =>
  bands.value.some((b) => b.type !== "background" && findTableOfContents(b.elements ?? []) !== null),
);
const isUnavailable = (type: string) =>
  (type === PAGE_BORDER_TYPE && hasPageBorder.value) ||
  (type === WATERMARK_TYPE && hasWatermark.value) ||
  (type === CONTENTS_TILE_TYPE && hasContents.value);

// Hover text: why a tile is disabled, or what the tile adds (its own line in
// elementLibrary.tileHints, else the preset's description)
const tileHint = (type: string): string | undefined => {
  if (isUnavailable(type)) return t("elementLibrary.added.hint");
  if (te(`elementLibrary.tileHints.${type}`)) return t(`elementLibrary.tileHints.${type}`);
  if (isFrameTemplateType(type)) return t(`framePresets.templateDescription.${type}`);
  if (isCoverDesignType(type) || isContentsDesignType(type)) return t(`pageDesigns.designs.${type}.tileHint`);
  if (isReportPartType(type)) return t(`reportParts.description.${type}`);
  if (type === PAGE_NUMBER_TYPE) return t("pagination.tileHint");
  if (type === "dateTime") return t("dateElement.tileHint");
  if (type === "chart") return t("chart.tileHint");
  if (type === "barcode") return t("barcode.tileHint");
  return undefined;
};

// The hover card: after a short pause, beside the tile, kept inside the window
const TILE_CARD_DELAY = 450;
const tileCard = ref<{ name: string; text?: string; how?: string; x: number; y: number } | null>(null);
const tileCardRef = ref<HTMLElement | null>(null);
let tileCardTimer: ReturnType<typeof setTimeout> | undefined;

function showTileCard(event: MouseEvent, element: any): void {
  // Part of Tutorial mode (Help menu)
  if (!helpStore.tutorialMode) return;
  const tile = event.currentTarget as HTMLElement;
  clearTimeout(tileCardTimer);
  tileCardTimer = setTimeout(() => {
    if (tileMenu.value) return;
    const rect = tile.getBoundingClientRect();
    const added = isUnavailable(element.type);
    tileCard.value = {
      name: t(element.name),
      text: tileHint(element.type),
      how: added
        ? undefined
        : t(hasTileMenu(element.type) ? "elementLibrary.tileHowChoose" : "elementLibrary.tileHowAdd"),
      x: rect.right + MENU_GAP,
      y: rect.top,
    };
    nextTick(() => {
      const card = tileCardRef.value;
      if (!card || !tileCard.value) return;
      const { width, height } = card.getBoundingClientRect();
      let { x, y } = tileCard.value;
      if (x + width > window.innerWidth - WINDOW_MARGIN) {
        x = rect.left;
        y = rect.bottom + MENU_GAP;
      }
      x = Math.max(WINDOW_MARGIN, Math.min(x, window.innerWidth - width - WINDOW_MARGIN));
      y = Math.max(WINDOW_MARGIN, Math.min(y, window.innerHeight - height - WINDOW_MARGIN));
      tileCard.value = { ...tileCard.value, x, y };
    });
  }, TILE_CARD_DELAY);
}

function hideTileCard(): void {
  clearTimeout(tileCardTimer);
  tileCard.value = null;
}

function handleDragStart(event: DragEvent, element: any): void {
  hideTileCard();
  closeTileMenu();
  if (isUnavailable(element.type)) {
    event.preventDefault();
    return;
  }
  emit("drag-start", event, element);
}

// The Page Number, Chart, Barcode, Table and Image tiles ask a question first
// (where / which type / typed or project data / which picture) when clicked;
// dragging them drops a default one. The Page Border / Watermark / Table of Contents tile, once
// there is one, offers Edit / Remove instead
type AddedTileType = typeof PAGE_BORDER_TYPE | typeof WATERMARK_TYPE | typeof CONTENTS_TILE_TYPE;
type TileMenuType = typeof PAGE_NUMBER_TYPE | "chart" | "barcode" | "table" | "image" | AddedTileType;
const isAddedMenu = (type: string): type is AddedTileType =>
  type === PAGE_BORDER_TYPE || type === WATERMARK_TYPE || type === CONTENTS_TILE_TYPE;
const addedKey = (type: AddedTileType) =>
  type === WATERMARK_TYPE ? "watermark" : type === CONTENTS_TILE_TYPE ? "contents" : "pageBorder";
const hasTileMenu = (type: string): type is TileMenuType =>
  type === PAGE_NUMBER_TYPE || type === "chart" || type === "barcode" || type === "table" || type === "image";

// Table tile: the same two choices as "Table content" in the table's properties
const TABLE_KINDS = [
  { value: "typed", labelKey: "customTable.typed", descKey: "customTable.typedDesc", icon: PencilLine },
  { value: "data", labelKey: "customTable.fromData", descKey: "customTable.fromDataDesc", icon: Database },
] as const;

// Image tile: where the picture comes from (the picture chooser's two tabs)
const IMAGE_KINDS = [
  { value: "photos", labelKey: "pictureChooser.tile.photos", descKey: "pictureChooser.tile.photosDesc", icon: Images },
  { value: "computer", labelKey: "pictureChooser.tile.computer", descKey: "pictureChooser.tile.computerDesc", icon: Upload },
] as const;

// One click adds the tile's item (tiles with a question open it instead). A
// double-click out of habit adds one, not two: a second click on the same tile
// within the double-click time is ignored.
const DOUBLE_CLICK_MS = 500;
let lastAdded: { type: string; at: number } | null = null;

function handleTileClick(event: MouseEvent, element: any): void {
  hideTileCard();
  if (hasTileMenu(element.type)) {
    openTileMenu(element.type, event.currentTarget as HTMLElement);
    return;
  }
  if (isUnavailable(element.type) && isAddedMenu(element.type)) {
    openTileMenu(element.type, event.currentTarget as HTMLElement);
    return;
  }
  const now = Date.now();
  if (lastAdded && lastAdded.type === element.type && now - lastAdded.at < DOUBLE_CLICK_MS) return;
  lastAdded = { type: element.type, at: now };
  emit("add-element", element);
}

// The question popover: beside the tile, kept inside the window
const tileMenu = ref<{ type: TileMenuType; x: number; y: number } | null>(null);
const tileMenuLabel = computed(() => {
  if (tileMenu.value?.type === "chart") return t("chart.chooseType");
  if (tileMenu.value?.type === "barcode") return t("barcode.chooseType");
  if (tileMenu.value?.type === "table") return t("customTable.chooseKind");
  if (tileMenu.value?.type === "image") return t("pictureChooser.tile.chooseKind");
  if (tileMenu.value && isAddedMenu(tileMenu.value.type)) return t(`elementLibrary.added.${addedKey(tileMenu.value.type)}.title`);
  return t("pagination.choosePosition");
});
const tileMenuRef = ref<HTMLElement | null>(null);
let menuTile: HTMLElement | null = null;
const MENU_GAP = 8;
const WINDOW_MARGIN = 8;

function openTileMenu(type: TileMenuType, tile: HTMLElement): void {
  if (tileMenu.value && menuTile === tile) return;
  closeTileMenu();
  menuTile = tile;
  const rect = tile.getBoundingClientRect();
  tileMenu.value = { type, x: rect.right + MENU_GAP, y: rect.top };
  document.addEventListener("mousedown", handleOutsideMenuPress, true);
  document.addEventListener("keydown", handleMenuKeydown, true);
  window.addEventListener("resize", closeTileMenu);
  window.addEventListener("scroll", closeTileMenu, true);
  nextTick(() => {
    const menu = tileMenuRef.value;
    if (!menu || !tileMenu.value) return;
    const { width, height } = menu.getBoundingClientRect();
    let { x, y } = tileMenu.value;
    // No room on the right: open below the tile instead
    if (x + width > window.innerWidth - WINDOW_MARGIN) {
      x = rect.left;
      y = rect.bottom + MENU_GAP;
    }
    x = Math.max(WINDOW_MARGIN, Math.min(x, window.innerWidth - width - WINDOW_MARGIN));
    y = Math.max(WINDOW_MARGIN, Math.min(y, window.innerHeight - height - WINDOW_MARGIN));
    tileMenu.value = { type, x, y };
    menu.querySelector<HTMLButtonElement>("button")?.focus();
  });
}

function closeTileMenu(): void {
  if (!tileMenu.value) return;
  tileMenu.value = null;
  document.removeEventListener("mousedown", handleOutsideMenuPress, true);
  document.removeEventListener("keydown", handleMenuKeydown, true);
  window.removeEventListener("resize", closeTileMenu);
  window.removeEventListener("scroll", closeTileMenu, true);
  menuTile?.focus?.();
  menuTile = null;
}

function handleOutsideMenuPress(event: MouseEvent): void {
  const target = event.target as Node;
  if (tileMenuRef.value?.contains(target) || menuTile?.contains(target)) return;
  closeTileMenu();
}

function handleMenuKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.stopPropagation();
    closeTileMenu();
  }
}

function choosePageNumberPosition(position: PaginationPosition): void {
  closeTileMenu();
  emit("insert-page-number", position);
}

function chooseChartType(chartType: ChartType): void {
  closeTileMenu();
  emit("insert-chart", chartType);
}

function chooseTableKind(kind: "typed" | "data"): void {
  closeTileMenu();
  emit("insert-table", kind);
}

function chooseImageKind(from: "photos" | "computer"): void {
  closeTileMenu();
  emit("insert-image", from);
}

function chooseAddedAction(action: "edit" | "remove"): void {
  const type = tileMenu.value?.type;
  closeTileMenu();
  if (!type || !isAddedMenu(type)) return;
  if (action === "edit") emit("edit-existing", type);
  else emit("remove-existing", type);
}

function chooseBarcodeType(barcodeType: BarcodeType): void {
  closeTileMenu();
  emit("insert-barcode", barcodeType);
}

// Barcode menu: each type's sample (drawn once the barcode library is in)
const barcodeSamples = computed(() => {
  const out = {} as Record<BarcodeType, BarcodePicture | null>;
  if (tileMenu.value?.type !== "barcode") return out;
  for (const code of BARCODE_TYPES) out[code.type] = barcodeSamplePicture(code.type);
  return out;
});

onBeforeUnmount(() => {
  closeTileMenu();
  hideTileCard();
});

</script>

<style scoped>
.element-library {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fcfcfe;
}

/* The open tab scrolls under the tabs */
.library-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  padding: 12px;
  gap: 12px;
  scrollbar-width: thin;
  scrollbar-color: #cfd5e1 transparent;
}

.library-body::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.library-body::-webkit-scrollbar-track {
  background: transparent;
}

.library-body::-webkit-scrollbar-thumb {
  background: #cfd5e1;
  border-radius: 4px;
}

.library-body::-webkit-scrollbar-thumb:hover {
  background: #b0b8c9;
}

.library-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(28, 27, 38, 0.07);
  background: #ffffff;
}

.library-header h3 {
  font-size: 14px !important;
  font-weight: 750 !important;
  letter-spacing: -0.01em;
  color: #1c1b26 !important;
}

.element-list-container h3,
.data-parameters-section h4,
.data-fields-section h4 {
  margin-top: 0;
  margin-bottom: 0;
  color: #1c1b26;
  font-size: 13px;
  font-weight: 650;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.add-button {
  width: 20px;
  height: 20px;
  border: none;
  background-color: #7c5cf7;
  color: white;
  border-radius: 50%;
  font-size: 14px;
  font-weight: bold;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.add-button:hover {
  background-color: #6440f4;
  transform: scale(1.1);
}

/* Sub-group title with a hairline after it */
.element-group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 2px 6px;
  color: #8a84a3;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.element-group-title::after {
  content: "";
  flex: 1;
  height: 1px;
  background: rgba(28, 27, 38, 0.07);
}

.category-body > .element-group-title:first-child {
  margin-top: 2px;
}

/* As many columns as fit: the panel can be narrow or wide */
.element-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 6px;
}

/* Preset tiles carry a picture: wider, fewer per row */
.element-list.has-previews {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.element-item.has-preview {
  gap: 6px;
  padding: 6px 6px 8px;
}

/* The preset on a small white page */
.element-preview-thumb {
  width: 100%;
  height: 62px;
  box-sizing: border-box;
  border-radius: 7px;
  /* No line of its own (the tile is the frame): a light grey page instead */
  background: #f7f7f9;
  transition: background-color 0.18s ease;
}

.element-item:hover .element-preview-thumb {
  background: #f3f0fd;
}

/* Page Border / Watermark / Table of Contents already there: not dragged, a click opens Edit / Remove */
.element-item.is-added {
  position: relative;
  cursor: pointer;
}
.added-badge {
  position: absolute;
  top: 4px;
  right: 4px;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 5px 1px 4px;
  border-radius: 999px;
  background: #e7f6ef;
  color: #15803d;
  font-size: 9px;
  font-weight: 700;
  line-height: 14px;
}

.element-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  min-width: 0;
  min-height: 68px;
  padding: 9px 4px 6px;
  /* White tiles with a thin grey line: the only frames in the panel */
  background: #ffffff;
  border: 1px solid #e7e7eb;
  border-radius: 10px;
  color: #27272a;
  cursor: grab;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
  box-shadow: 0 1px 2px rgba(23, 20, 44, 0.03);
}

.element-item:hover {
  border-color: rgba(100, 64, 244, 0.35);
  box-shadow: 0 6px 16px rgba(100, 64, 244, 0.1);
}

.element-item:active {
  cursor: grabbing;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.06);
}

.element-item.is-open {
  border-color: #7c5cf7;
  box-shadow: 0 0 0 3px rgba(124, 92, 247, 0.14);
}

.tile-card {
  position: fixed;
  z-index: 2000;
  display: grid;
  gap: 4px;
  width: max-content;
  max-width: 260px;
  padding: 10px 12px;
  border: 1px solid #e6e5ee;
  border-radius: 10px;
  background: #ffffff;
  box-shadow:
    0 12px 28px rgba(23, 20, 44, 0.14),
    0 2px 6px rgba(23, 20, 44, 0.06);
  pointer-events: none;
  animation: tile-card-in 0.14s ease;
}
@keyframes tile-card-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tile-card {
    animation: none;
  }
}
.tile-card-name {
  color: #1c1b26;
  font-size: 13px;
  font-weight: 700;
}
.tile-card-text {
  color: #45425a;
  font-size: 12.5px;
  line-height: 1.45;
}
.tile-card-how {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  color: #6440f4;
  font-size: 12px;
  font-weight: 600;
}

.tile-menu {
  position: fixed;
  z-index: 2000;
  width: 264px;
  padding: 12px;
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 6px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.15);
}

.tile-menu.is-chart {
  width: 300px;
}

.tile-menu-title {
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 600;
  color: #333;
}

.page-number-menu-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.page-number-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 4px;
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 11px;
  line-height: 1.2;
  color: #555;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.page-number-option:hover,
.page-number-option:focus-visible {
  outline: none;
  border-color: #6440f4;
  background-color: #f1edff;
  color: #1f2937;
}

/* Mini page: where the page number goes */
.page-thumb {
  position: relative;
  width: 38px;
  height: 50px;
  box-sizing: border-box;
  border: 1.5px solid #9ca3af;
  border-radius: 2px;
  background: #fff;
}

.page-thumb-lines {
  position: absolute;
  left: 6px;
  right: 6px;
  top: 16px;
  height: 17px;
  /* Four text lines, the last one shorter */
  background:
    linear-gradient(#d1d5db, #d1d5db) 0 0 / 100% 2px no-repeat,
    linear-gradient(#d1d5db, #d1d5db) 0 5px / 100% 2px no-repeat,
    linear-gradient(#d1d5db, #d1d5db) 0 10px / 100% 2px no-repeat,
    linear-gradient(#d1d5db, #d1d5db) 0 15px / 70% 2px no-repeat;
}

.page-thumb-number {
  position: absolute;
  width: 10px;
  height: 4px;
  border-radius: 1px;
  background: #6440f4;
}

.page-thumb-number.is-top {
  top: 4px;
}

.page-thumb-number.is-bottom {
  bottom: 4px;
}

.page-thumb-number.is-center {
  left: 50%;
  transform: translateX(-50%);
}

.page-thumb-number.is-right {
  right: 4px;
}

.chart-menu-group + .chart-menu-group {
  margin-top: 10px;
}

.chart-menu-group-title {
  margin-bottom: 4px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #888;
}

.chart-menu-options {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
}

.chart-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.2;
  color: #374151;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.chart-option svg {
  flex-shrink: 0;
  color: #6b7280;
}

.chart-option:hover,
.chart-option:focus-visible {
  outline: none;
  border-color: #6440f4;
  background-color: #f1edff;
  color: #1f2937;
}

.tile-menu.is-barcode {
  width: 340px;
}

.barcode-menu-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.barcode-option {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  min-width: 0;
  padding: 5px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

/* The sample on a white label over a tinted tile, like the properties cards */
.barcode-option-sample {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 3px 10px;
  box-sizing: border-box;
  border-radius: 4px;
  background: #f3f4f6;
}

.barcode-option-sample img {
  display: block;
  width: 100%;
  height: 100%;
  padding: 2px;
  box-sizing: border-box;
  object-fit: contain;
  background: #fff;
  border-radius: 2px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.18);
}

.barcode-option-sample.is-square img {
  width: 30px;
}

.barcode-option-sample.is-postal img {
  height: 16px;
}

.barcode-option-name {
  overflow: hidden;
  font-size: 11px;
  line-height: 1.2;
  color: #374151;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.barcode-option:hover,
.barcode-option:focus-visible {
  outline: none;
  border-color: #6440f4;
  background-color: #f1edff;
}

.table-kind-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.table-kind-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 10px;
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 4px;
  color: #555;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.table-kind-option svg {
  flex-shrink: 0;
  margin-top: 1px;
}

.table-kind-option:hover,
.table-kind-option:focus-visible {
  outline: none;
  border-color: #6440f4;
  background-color: #f1edff;
  color: #1f2937;
}

/* Remove is red all the time (the app's Delete rule) */
.table-kind-option.is-remove,
.table-kind-option.is-remove .table-kind-name {
  color: #dc2626;
}
.table-kind-option.is-remove:hover,
.table-kind-option.is-remove:focus-visible {
  border-color: #dc2626;
  background-color: #fef2f2;
}

.table-kind-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.table-kind-name {
  font-size: 12px;
  font-weight: 600;
  color: #1f2937;
}

.table-kind-desc {
  font-size: 11px;
  line-height: 1.35;
  color: #6b7280;
}

.tile-menu-hint {
  margin-top: 10px;
  font-size: 11px;
  line-height: 1.4;
  color: #888;
}

/* Each category is a card */
/* Flat sections: no card around them, a thin line between them */
.element-category {
  padding: 4px 0 14px;
}

.element-category + .element-category {
  padding-top: 14px;
  border-top: 1px solid #eeedf3;
}

.category-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 -6px 8px;
  padding: 4px 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6f6a7e;
  cursor: pointer;
  border-radius: 8px;
  background-color: transparent;
  transition: background-color 0.15s ease, color 0.15s ease;
  user-select: none;
}

.category-header:hover {
  background-color: transparent;
  color: #6f6a7e;
}

.category-title {
  flex: 1;
}

.category-arrow {
  flex-shrink: 0;
  color: var(--prop-text-tertiary, #8a84a3);
  transition: color 0.15s ease, transform 0.15s ease;
}

.category-arrow.is-closed {
  transform: rotate(-90deg);
}

.category-header:hover .category-arrow {
  color: #3b3850;
}

/* Icon in a soft badge */
.element-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: #f1edfe;
  color: #6440f4;
  font-size: 18px;
  transition: background-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
}

.element-icon :deep(svg) {
  width: 16px;
  height: 16px;
  color: currentColor;
}

.element-item:hover .element-icon {
  background: #e7e0fd;
  color: #5b3ee0;
}

/* Two lines at most, words never split in the middle */
.element-name {
  display: -webkit-box;
  line-clamp: 2;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 100%;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.25;
  text-align: center;
  word-break: normal;
  overflow-wrap: normal;
  hyphens: auto;
}

/* The Project Fields tab: no card, it fills its tab */
.data-fields-section {
  padding: 2px 0 10px;
}

.fields-mini-view {
  max-height: 160px;
  overflow-y: auto;
}

.field-mini-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px;
  margin-bottom: 4px;
  background-color: #f0f0f0;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  font-size: 12px;
  transition: all 0.2s ease;
}

.field-mini-item:hover {
  background-color: #e0e0e0;
}

.field-info {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
}

.field-name {
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-right: 8px;
}

.field-type {
  font-size: 10px;
  color: #666;
  white-space: nowrap;
}

.field-actions {
  display: flex;
  gap: 4px;
  margin-left: 8px;
}

.action-button {
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 3px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  transition: all 0.2s;
}

.edit-button {
  background-color: #f0f0f0;
  color: #333;
}

.edit-button:hover {
  background-color: #e0e0e0;
}

.delete-button {
  background-color: #f0f0f0;
  color: #e74c3c;
}

.delete-button:hover {
  background-color: #ffe6e6;
}

.empty-state {
  padding: 20px 10px;
  text-align: center;
  color: #999;
  font-size: 12px;
}

.empty-hint {
  font-size: 10px;
  margin-top: 4px;
  color: #ccc;
}

/* Scrollbar style */
.fields-mini-view {
  scrollbar-width: thin;
  scrollbar-color: #cfd5e1 transparent;
}

.fields-mini-view::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.fields-mini-view::-webkit-scrollbar-track {
  background: transparent;
}

.fields-mini-view::-webkit-scrollbar-thumb {
  background: #cfd5e1;
  border-radius: 4px;
}

.fields-mini-view::-webkit-scrollbar-thumb:hover {
  background: #b0b8c9;
}
</style>
