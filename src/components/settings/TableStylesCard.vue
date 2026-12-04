<template>
  <!-- The user's saved table styles ("My styles", saved from a table in any
       template): seen here, and while editing renamed, recoloured or deleted.
       The page saves them with the other Default Settings (Save). -->
  <div class="settings-section table-styles-section">
    <div class="ts-header">
      <h5>
        {{ t("defaultSettings.tableStyles.title") }}
        <SettingHelpButton id="defaultTableStyles" />
      </h5>
      <span class="ts-count">{{ t("defaultSettings.tableStyles.count", styles.length) }}</span>
    </div>
    <SettingHelpText id="defaultTableStyles" />

    <p v-if="!styles.length" class="ts-empty">
      <Paintbrush :size="14" aria-hidden="true" />
      <span>{{ t("defaultSettings.tableStyles.empty") }}</span>
    </p>

    <template v-else>
      <div class="ts-tiles" role="listbox" :aria-label="t('defaultSettings.tableStyles.title')">
        <button
          v-for="style in styles"
          :key="style.id"
          type="button"
          role="option"
          class="ts-tile"
          :class="{ active: style.id === selected?.id }"
          :aria-selected="style.id === selected?.id"
          :title="style.name"
          @click="selectedId = style.id"
        >
          <span class="ts-swatch" aria-hidden="true">
            <span :style="{ background: lookSwatch(style.look).header }"></span>
            <span :style="{ background: lookSwatch(style.look).row }"></span>
            <span :style="{ background: lookSwatch(style.look).stripe }"></span>
          </span>
          <span class="ts-tile-name">{{ style.name }}</span>
        </button>
      </div>

      <div v-if="selected" class="ts-detail">
        <!-- What a table in this style looks like -->
        <div class="ts-preview" :style="{ fontSize: `${Math.min(14, selected.look.fontSize + 1)}px` }" aria-hidden="true">
          <div class="ts-preview-row" :style="cellCss('header')">
            <span v-for="n in 3" :key="n" :style="cellCss('header', 0, n)">{{ t("defaultSettings.tableStyles.column", { n }) }}</span>
          </div>
          <div v-for="r in 3" :key="r" class="ts-preview-row">
            <span v-for="n in 3" :key="n" :style="cellCss('row', r - 1, n)">{{ n === 3 ? (r * 120).toLocaleString() : t("defaultSettings.tableStyles.sample") }}</span>
          </div>
          <div class="ts-preview-row">
            <span v-for="n in 3" :key="n" :style="cellCss('totals', 0, n)">{{ n === 1 ? t("dataTable.totals.label") : n === 3 ? "720" : "" }}</span>
          </div>
        </div>

        <div class="ts-side">
          <template v-if="!editing">
            <strong class="ts-name">{{ selected.name }}</strong>
            <p class="ts-hint">{{ t("defaultSettings.tableStyles.viewHint") }}</p>
          </template>

          <template v-else>
            <label class="ts-field">
              <span class="ts-label">{{ t("dataTable.style.name") }}</span>
              <input
                class="ts-input"
                :value="selected.name"
                maxlength="40"
                :aria-label="t('dataTable.style.name')"
                @input="rename(($event.target as HTMLInputElement).value)"
                @blur="keepName"
              />
            </label>

            <div v-for="group in GROUPS" :key="group.part" class="ts-group">
              <span class="ts-group-title">{{ t(`dataTable.style.parts.${group.part}`) }}</span>
              <div class="ts-row">
                <label v-for="field in group.colors" :key="field" class="ts-color">
                  <ColorSwatchPicker
                    :model-value="selected.look[field]"
                    @update:model-value="setLook(field, $event.toUpperCase())"
                  />
                  <span>{{ t(`dataTable.style.fields.${field}`) }}</span>
                </label>
                <button
                  v-if="group.bold"
                  type="button"
                  class="ts-toggle"
                  :class="{ active: !!selected.look[group.bold] }"
                  :aria-pressed="!!selected.look[group.bold]"
                  :title="t('properties.bold')"
                  @click="setLook(group.bold, !selected.look[group.bold])"
                >
                  <Bold :size="13" aria-hidden="true" />
                </button>
              </div>
              <!-- Body rows take these colours in turn (1 to 4) -->
              <div v-if="group.part === 'rows'" class="ts-row">
                <div v-for="(rowColor, i) in selected.look.rowColors" :key="i" class="ts-row-color">
                  <label class="ts-color">
                    <ColorSwatchPicker :model-value="rowColor" @update:model-value="setRowColor(i, $event)" />
                    <span>{{ t("dataTable.style.rowN", { n: i + 1 }) }}</span>
                  </label>
                  <button
                    v-if="selected.look.rowColors.length > 1"
                    type="button"
                    class="ts-icon-btn"
                    :title="t('dataTable.style.removeRowColor', { n: i + 1 })"
                    @click="removeRowColor(i)"
                  >
                    <Trash2 :size="12" />
                  </button>
                </div>
                <button
                  v-if="selected.look.rowColors.length < MAX_ROW_COLORS"
                  type="button"
                  class="ts-add"
                  :title="t('dataTable.style.addRowColorHint')"
                  @click="addRowColor"
                >
                  <Plus :size="12" aria-hidden="true" />
                  {{ t("dataTable.style.addRowColor") }}
                </button>
              </div>
            </div>

            <div class="ts-group">
              <span class="ts-group-title">{{ t("dataTable.style.parts.lines") }}</span>
              <div class="ts-segment" role="radiogroup" :aria-label="t('dataTable.style.parts.lines')">
                <button
                  v-for="option in LINE_KINDS"
                  :key="option"
                  type="button"
                  role="radio"
                  :aria-checked="selected.look.lines === option"
                  :class="{ active: selected.look.lines === option }"
                  @click="setLook('lines', option)"
                >
                  {{ t(`dataTable.style.lines.${option}`) }}
                </button>
              </div>
              <div v-if="selected.look.lines !== 'none'" class="ts-row">
                <label v-for="field in LINE_COLORS" :key="field" class="ts-color">
                  <ColorSwatchPicker :model-value="selected.look[field]" @update:model-value="setLook(field, $event.toUpperCase())" />
                  <span>{{ t(`dataTable.style.fields.${field}`) }}</span>
                </label>
              </div>
            </div>

            <label class="ts-field ts-size">
              <span class="ts-label">{{ t("dataTable.style.fontSize") }}</span>
              <span class="ts-unit">
                <input type="number" min="6" max="24" :value="selected.look.fontSize" @change="setFontSize($event)" />
                <span>pt</span>
              </span>
            </label>

            <div class="ts-delete">
              <template v-if="confirmDelete">
                <span class="ts-question">{{ t("defaultSettings.tableStyles.deleteQuestion", { name: selected.name }) }}</span>
                <button type="button" class="ts-link is-danger" @click="deleteSelected">{{ t("common.delete") }}</button>
                <button type="button" class="ts-link" @click="confirmDelete = false">{{ t("common.cancel") }}</button>
              </template>
              <button v-else type="button" class="ts-delete-btn" @click="confirmDelete = true">
                <Trash2 :size="13" aria-hidden="true" />
                {{ t("dataTable.style.deleteStyle", { name: selected.name }) }}
              </button>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Bold, Paintbrush, Plus, Trash2 } from "@lucide/vue";
import ColorSwatchPicker from "@/components/common/ColorSwatchPicker.vue";
import SettingHelpButton from "@/components/help/SettingHelpButton.vue";
import SettingHelpText from "@/components/help/SettingHelpText.vue";
import { MAX_ROW_COLORS, lookSwatch, rowColorAt } from "@/utils/table/tableThemes";
import type { SavedTableStyle, TableLook } from "@/types/dataSource";

type ColorField = "headerBackground" | "headerText" | "rowText" | "totalsBackground" | "totalsText" | "lineColor" | "ruleColor";
type Part = "header" | "row" | "totals";

const GROUPS: { part: "header" | "rows" | "totals"; colors: ColorField[]; bold?: "headerBold" | "rowBold" | "totalsBold" }[] = [
  { part: "header", colors: ["headerBackground", "headerText"], bold: "headerBold" },
  { part: "rows", colors: ["rowText"], bold: "rowBold" },
  { part: "totals", colors: ["totalsBackground", "totalsText"], bold: "totalsBold" },
];
const LINE_KINDS = ["grid", "rows", "none"] as const;
const LINE_COLORS: ColorField[] = ["lineColor", "ruleColor"];

const props = defineProps<{
  styles: SavedTableStyle[];
  // The page is being edited (Edit … Save / Cancel); otherwise only looked at
  editing: boolean;
}>();
const emit = defineEmits<{ "update:styles": [styles: SavedTableStyle[]] }>();

const { t } = useI18n();

const selectedId = ref<string | null>(props.styles[0]?.id ?? null);
const selected = computed(() => props.styles.find((s) => s.id === selectedId.value) ?? props.styles[0] ?? null);
const confirmDelete = ref(false);
watch(selectedId, () => (confirmDelete.value = false));
watch(
  () => props.editing,
  () => (confirmDelete.value = false),
);

// One style changed: the list with it replaced
function update(patch: (style: SavedTableStyle) => SavedTableStyle): void {
  const current = selected.value;
  if (!current) return;
  emit(
    "update:styles",
    props.styles.map((s) => (s.id === current.id ? patch(s) : s)),
  );
}

function setLook<K extends keyof TableLook>(field: K, value: TableLook[K]): void {
  update((s) => ({ ...s, look: { ...s.look, rowColors: [...s.look.rowColors], [field]: value } }));
}

function rename(name: string): void {
  update((s) => ({ ...s, name: name.slice(0, 40) }));
}
// An empty name isn't kept: the style gets the usual name back
function keepName(): void {
  if (selected.value && !selected.value.name.trim()) rename(t("dataTable.style.defaultName"));
}

function setRowColor(index: number, value: string): void {
  const colors = selected.value?.look.rowColors ?? [];
  setLook("rowColors", colors.map((c, i) => (i === index ? value.toUpperCase() : c)));
}
function addRowColor(): void {
  const colors = selected.value?.look.rowColors ?? [];
  if (colors.length >= MAX_ROW_COLORS) return;
  setLook("rowColors", [...colors, colors[colors.length - 1] ?? "#FFFFFF"]);
}
function removeRowColor(index: number): void {
  const colors = selected.value?.look.rowColors ?? [];
  if (colors.length > 1) setLook("rowColors", colors.filter((_, i) => i !== index));
}
function setFontSize(event: Event): void {
  const n = Math.round(Number((event.target as HTMLInputElement).value));
  if (Number.isFinite(n) && n >= 6 && n <= 24) setLook("fontSize", n);
  else (event.target as HTMLInputElement).value = String(selected.value?.look.fontSize ?? 10);
}

function deleteSelected(): void {
  const current = selected.value;
  if (!current) return;
  const index = props.styles.findIndex((s) => s.id === current.id);
  const rest = props.styles.filter((s) => s.id !== current.id);
  selectedId.value = rest[Math.min(index, rest.length - 1)]?.id ?? null;
  confirmDelete.value = false;
  emit("update:styles", rest);
}

// A preview cell drawn in the style (column 3 holds numbers: right aligned)
function cellCss(part: Part, rowIndex = 0, column = 0): Record<string, string> {
  const look = selected.value?.look;
  if (!look) return {};
  const css: Record<string, string> = {};
  if (column === 0) return css;
  const background =
    part === "header" ? look.headerBackground : part === "totals" ? look.totalsBackground : rowColorAt(look, rowIndex);
  const color = part === "header" ? look.headerText : part === "totals" ? look.totalsText : look.rowText;
  const bold = part === "header" ? look.headerBold : part === "totals" ? look.totalsBold : !!look.rowBold;
  css.background = background;
  css.color = color;
  css.fontWeight = bold ? "700" : "400";
  css.textAlign = column === 3 ? "right" : "left";
  const line = `1px solid ${look.lineColor}`;
  if (look.lines === "grid") {
    css.borderRight = line;
    css.borderBottom = line;
    if (column === 1) css.borderLeft = line;
  } else if (look.lines === "rows") {
    css.borderBottom = line;
  }
  if (look.lines !== "none" && (part === "header" || part === "totals")) {
    css[part === "header" ? "borderBottom" : "borderTop"] = `2px solid ${look.ruleColor}`;
  }
  return css;
}
</script>

<style scoped>
.table-styles-section {
  grid-column: 1 / -1;
}

.ts-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.ts-header h5 {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  color: #1c1b26;
  font-size: 13px;
  font-weight: 700;
}

.ts-count {
  color: #8a84a3;
  font-size: 11.5px;
}

.ts-empty {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 12px 14px;
  border: 1px dashed rgba(28, 27, 38, 0.14);
  border-radius: 8px;
  color: #6e6a80;
  font-size: 12.5px;
}

.ts-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.ts-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 8px;
  border: 1px solid rgba(28, 27, 38, 0.1);
  border-radius: 10px;
  background: #fff;
  color: #1c1b26;
  font-size: 12px;
  cursor: pointer;
}

.ts-tile:hover {
  border-color: #c4b5fd;
}

.ts-tile.active {
  border-color: #6440f4;
  box-shadow: 0 0 0 2px rgba(100, 64, 244, 0.15);
  color: #6440f4;
  font-weight: 600;
}

.ts-swatch {
  display: flex;
  flex-direction: column;
  width: 44px;
  border: 1px solid rgba(28, 27, 38, 0.1);
  border-radius: 4px;
  overflow: hidden;
}

.ts-swatch span {
  height: 6px;
}

.ts-tile-name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ts-detail {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) minmax(280px, 1.4fr);
  gap: 16px;
  padding: 12px;
  border: 1px solid rgba(28, 27, 38, 0.08);
  border-radius: 10px;
  background: #fbfbfe;
}

@media (max-width: 900px) {
  .ts-detail {
    grid-template-columns: minmax(0, 1fr);
  }
}

.ts-preview {
  align-self: start;
  border-radius: 4px;
  overflow: hidden;
  background: #fff;
}

.ts-preview-row {
  display: grid;
  grid-template-columns: 1.2fr 1fr 0.8fr;
}

.ts-preview-row span {
  min-height: 24px;
  padding: 4px 8px;
  box-sizing: border-box;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-side {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.ts-name {
  font-size: 14px;
  color: #1c1b26;
}

.ts-hint {
  margin: 0;
  color: #6e6a80;
  font-size: 12px;
  line-height: 1.45;
}

.ts-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ts-label,
.ts-group-title {
  color: #6f6a7e;
  font-size: 11px;
  font-weight: 600;
}

.ts-input {
  padding: 6px 8px;
  border: 1px solid rgba(28, 27, 38, 0.12);
  border-radius: 6px;
  font-size: 12.5px;
  outline: none;
}

.ts-input:focus {
  border-color: #6440f4;
  box-shadow: 0 0 0 2px rgba(124, 92, 247, 0.14);
}

.ts-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ts-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.ts-color {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #45425a;
  font-size: 12px;
}

.ts-row-color {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.ts-toggle,
.ts-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 1px solid rgba(28, 27, 38, 0.12);
  border-radius: 6px;
  background: #fff;
  color: #45425a;
  cursor: pointer;
}

/* A bin inside the list: grey, red when pointed at */
.ts-icon-btn {
  width: 22px;
  height: 22px;
  border-color: transparent;
  color: #8a84a3;
}

.ts-icon-btn:hover {
  background: #fef2f2;
  color: #dc2626;
}

.ts-toggle.active {
  border-color: #6440f4;
  background: #f1edfe;
  color: #6440f4;
}

.ts-add {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: 1px dashed rgba(100, 64, 244, 0.45);
  border-radius: 999px;
  background: #fff;
  color: #6440f4;
  font-size: 11.5px;
  cursor: pointer;
}

.ts-segment {
  display: inline-flex;
  align-self: flex-start;
  border: 1px solid rgba(28, 27, 38, 0.12);
  border-radius: 8px;
  overflow: hidden;
}

.ts-segment button {
  padding: 4px 10px;
  border: none;
  background: #fff;
  color: #45425a;
  font-size: 12px;
  cursor: pointer;
}

.ts-segment button + button {
  border-left: 1px solid rgba(28, 27, 38, 0.12);
}

.ts-segment button.active {
  background: #f1edfe;
  color: #6440f4;
  font-weight: 600;
}

.ts-size {
  max-width: 140px;
}

.ts-unit {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid rgba(28, 27, 38, 0.12);
  border-radius: 6px;
  background: #fff;
}

.ts-unit input {
  width: 100%;
  border: none;
  outline: none;
  font-size: 12px;
}

.ts-unit span {
  color: #8a84a3;
  font-size: 10px;
}

.ts-delete {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(28, 27, 38, 0.1);
}

.ts-delete-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid rgba(180, 35, 24, 0.3);
  border-radius: 999px;
  background: #fff;
  color: #b42318;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.ts-question {
  color: #1c1b26;
  font-size: 12px;
}

.ts-link {
  padding: 0;
  border: none;
  background: none;
  color: #6440f4;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ts-link.is-danger {
  color: #b42318;
}
</style>
