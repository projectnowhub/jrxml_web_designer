<template>
  <!-- A table's title, printed above it; a Table of Contents can list it -->
  <div class="card">
    <h5>{{ t("tableCaption.title") }}<SettingHelpButton id="tableCaption" /></h5>
    <SettingHelpText id="tableCaption" />
    <label class="switch-row">
      <span class="switch-text">
        <span class="switch-title">{{ t("tableCaption.show") }}</span>
        <span class="switch-desc">{{ t("tableCaption.showDesc") }}</span>
      </span>
      <input type="checkbox" class="switch" :checked="!!caption" @change="setShown(($event.target as HTMLInputElement).checked)" />
    </label>

    <template v-if="caption">
      <label class="field first-field">
        <span class="field-label">{{ t("tableCaption.text") }}</span>
        <input v-live-change
          class="text-input"
          :value="caption.text"
          :maxlength="CAPTION_TEXT_MAX"
          :placeholder="t('tableCaption.textPlaceholder')"
          @change="setText(($event.target as HTMLInputElement).value)"
        />
      </label>

      <!-- Its look -->
      <div class="look-row">
        <label class="field size-field">
          <span class="field-label">{{ t("tableCaption.size") }}</span>
          <input v-live-change
            class="text-input"
            type="number"
            min="6"
            max="36"
            :value="caption.fontSize"
            @change="setSize(($event.target as HTMLInputElement).value)"
          />
        </label>
        <div class="field">
          <span class="field-label">{{ t("tableCaption.style") }}</span>
          <div class="btn-row">
            <button
              type="button"
              class="icon-btn"
              :class="{ active: caption.bold }"
              :title="t('tableCaption.bold')"
              :aria-pressed="caption.bold"
              @click="update((c) => (c.bold = !c.bold))"
            >
              <Bold :size="13" aria-hidden="true" />
            </button>
            <button
              v-for="a in ALIGNS"
              :key="a.value"
              type="button"
              class="icon-btn"
              :class="{ active: caption.align === a.value }"
              :title="t(a.label)"
              :aria-pressed="caption.align === a.value"
              @click="update((c) => (c.align = a.value))"
            >
              <component :is="a.icon" :size="13" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div class="field">
          <span class="field-label">{{ t("tableCaption.colour") }}</span>
          <ColorSwatchPicker :model-value="caption.color" @update:model-value="$event && setColor($event)" />
        </div>
      </div>
      <p class="form-hint">{{ t(onNormalPage ? "tableCaption.contentsHint" : "tableCaption.notNormalHint") }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { AlignCenter, AlignLeft, AlignRight, Bold } from "@lucide/vue";
import SettingHelpButton from "../../help/SettingHelpButton.vue";
import SettingHelpText from "../../help/SettingHelpText.vue";
import ColorSwatchPicker from "../../common/ColorSwatchPicker.vue";
import { useReportStore } from "@/stores/report";
import { pageKind } from "@/utils/specialPages";
import notification from "@/utils/notification";
import {
  CAPTION_TEXT_MAX,
  defaultCaption,
  suggestedCaptionText,
  type CaptionedTable,
} from "@/utils/table/tableCaption";
import type { TableCaption } from "@/types";

const ALIGNS = [
  { value: "Left" as const, icon: AlignLeft, label: "tableCaption.alignLeft" },
  { value: "Center" as const, icon: AlignCenter, label: "tableCaption.alignCenter" },
  { value: "Right" as const, icon: AlignRight, label: "tableCaption.alignRight" },
];

const props = defineProps<{ element: CaptionedTable }>();

const { t } = useI18n();
const report = useReportStore();

const caption = computed(() => props.element.caption);
const onNormalPage = computed(
  () =>
    report.bands.find((b) => b.type === "detail")?.elements.includes(props.element) === true &&
    pageKind(report.reportProperties, props.element.pageIndex) === "normal",
);

// One undo step per change; a colour being dragged is one step
let lastColourAt = 0;
function update(mutate: (caption: TableCaption) => void, record = true) {
  const c = props.element.caption;
  if (!c) return;
  if (record) report.saveStateToHistory();
  mutate(c);
  report.updateJrxml();
}

// On: a title with the table's name (its Project Fields table); the table
// moves down when there is no room above it (said in a message)
function setShown(on: boolean) {
  if (on === !!props.element.caption) return;
  report.saveStateToHistory();
  if (on) {
    const y = props.element.y;
    props.element.caption = defaultCaption(suggestedCaptionText(props.element));
    report.updateJrxml();
    if (props.element.y !== y) notification.info(t("tableCaption.madeRoom"));
  } else {
    delete props.element.caption;
    report.updateJrxml();
  }
}

function setText(value: string) {
  const text = value.slice(0, CAPTION_TEXT_MAX);
  if (caption.value?.text === text) return;
  update((c) => (c.text = text));
}

function setSize(value: string) {
  const size = Math.round(Number(value));
  if (!Number.isFinite(size) || size < 6) return;
  const next = Math.min(36, size);
  if (caption.value?.fontSize === next) return;
  update((c) => (c.fontSize = next));
}

function setColor(value: string) {
  if (caption.value?.color === value) return;
  const now = Date.now();
  update((c) => (c.color = value), now - lastColourAt > 1000);
  lastColourAt = now;
}
</script>

<style scoped>
.card {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid rgba(28, 27, 38, 0.08);
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.04);
}

.card h5 {
  margin: 0 0 8px;
  font-size: var(--prop-font-size-sm);
  font-weight: 600;
  color: var(--prop-text-primary);
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  cursor: pointer;
}

.switch-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.switch-title {
  font-size: var(--prop-font-size-sm);
  font-weight: 600;
  color: var(--prop-text-primary);
}

.switch-desc {
  font-size: var(--prop-font-size-xs);
  line-height: 1.4;
  color: var(--prop-text-tertiary);
}

.switch {
  appearance: none;
  position: relative;
  flex-shrink: 0;
  width: 34px;
  height: 20px;
  margin: 0;
  border-radius: 10px;
  background: #d4d2de;
  cursor: pointer;
  transition: background 0.15s;
}

.switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transition: transform 0.15s;
}

.switch:checked {
  background: var(--prop-primary-color, #6440f4);
}

.switch:checked::after {
  transform: translateX(14px);
}

.switch:focus-visible {
  outline: 2px solid rgba(100, 64, 244, 0.4);
  outline-offset: 2px;
}

.field {
  display: block;
  min-width: 0;
}

.first-field {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--prop-border-color);
}

.field-label {
  display: block;
  margin-bottom: 4px;
  font-size: 11px;
  font-weight: 500;
  color: var(--prop-text-secondary);
}

.text-input {
  width: 100%;
  height: 28px;
  margin-bottom: 8px;
  padding: 0 6px;
  border: 1px solid var(--prop-border-color);
  border-radius: 6px;
  background: #fff;
  font-size: 12px;
  box-sizing: border-box;
}

.look-row {
  display: grid;
  grid-template-columns: 64px auto auto;
  gap: 10px;
  align-items: start;
}

.btn-row {
  display: flex;
  gap: 4px;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: #f4f3f8;
  color: var(--prop-text-secondary);
  cursor: pointer;
}

.icon-btn:hover {
  color: var(--prop-text-primary);
}

.icon-btn.active {
  box-shadow: inset 0 0 0 1.5px var(--prop-primary-color, #6440f4);
  background: #f1edff;
  color: var(--prop-primary-color, #6440f4);
}

.form-hint {
  margin: 6px 0 0;
  font-size: var(--prop-font-size-xs);
  line-height: 1.4;
  color: var(--prop-text-tertiary);
}
</style>
