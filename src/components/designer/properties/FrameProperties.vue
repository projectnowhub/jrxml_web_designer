<template>
  <div class="frame-properties">
    <div class="frame-card-head">
      <h5>{{ titleKey ? t(titleKey) : isPageBorder ? t("framePresets.pageBorderTitle") : t("frame.title") }}<SettingHelpButton id="boxStyle" /></h5>
      <span v-if="!activePreset" class="custom-badge">{{ t("framePresets.custom") }}</span>
    </div>
    <SettingHelpText id="boxStyle" />

    <!-- Border presets (one active at a time) -->
    <span class="field-label">{{ t("framePresets.styleLabel") }}</span>
    <div class="preset-grid" role="radiogroup" :aria-label="t('framePresets.styleLabel')">
      <button
        v-for="preset in OFFERED_BORDER_PRESETS"
        :key="preset.id"
        type="button"
        role="radio"
        class="preset-swatch"
        :class="{ active: activePreset === preset.id }"
        :aria-checked="activePreset === preset.id"
        :title="t(preset.labelKey)"
        @click="applyPreset(preset)"
      >
        <span class="preset-sample-wrap">
          <span class="preset-sample" :class="{ 'is-none': preset.id === 'none' }" :style="previewStyle(preset)"></span>
        </span>
        <span class="preset-name">{{ t(preset.labelKey) }}</span>
      </button>
    </div>
    <p class="form-hint">{{ t("framePresets.customizeHint") }}</p>

    <!-- The page border: which special pages it prints on -->
    <template v-if="isPageBorder">
      <div class="frame-card-head border-pages-head">
        <h5>{{ t("framePresets.borderPages.title") }}<SettingHelpButton id="pageBorderPages" /></h5>
      </div>
      <SettingHelpText id="pageBorderPages" />
      <label class="border-page-option" :class="{ 'is-off': !coverChoice.available }">
        <input
          type="checkbox"
          :checked="coverChoice.checked"
          :disabled="!coverChoice.available"
          @change="setOnCover(($event.target as HTMLInputElement).checked)"
        />
        <span>{{ t("framePresets.borderPages.cover") }}</span>
      </label>
      <p class="form-hint">{{ coverChoice.note }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import SettingHelpButton from "../../help/SettingHelpButton.vue";
import SettingHelpText from "../../help/SettingHelpText.vue";
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReportStore } from '@/stores/report';
import { specialPages } from '@/utils/specialPages';
import {
  applyBorderPreset,
  borderOnCover,
  withBorderOnCover,
  OFFERED_BORDER_PRESETS,
  BORDER_SIDES,
  getActiveBorderPreset,
  getSidePen,
  type BorderPreset,
} from '../../../utils/framePresets';

const props = defineProps<{
  element: any;
  // Frame lives in the Background band (drawn on every page)
  isPageBorder?: boolean;
  // Its own title (a Location's frame)
  titleKey?: string;
  reportFields?: Array<{ name: string; class?: string }>;
  reportParameters?: Array<{ name: string; class?: string }>;
  reportVariables?: Array<{ name: string; class?: string }>;
}>();

const emit = defineEmits<{
  'update:element': [element: any];
}>();

const { t } = useI18n();

const activePreset = computed(() => getActiveBorderPreset(props.element.box));

// "Show on the cover page": only for a cover with margins (a whole-sheet
// cover never has the border); the other pages always have it
const report = useReportStore();
const coverChoice = computed(() => {
  const { cover, fullPageCover } = specialPages(report.reportProperties);
  const available = cover && !fullPageCover;
  return {
    available,
    checked: available && borderOnCover(props.element),
    note: t(
      !cover
        ? 'framePresets.borderPages.noCover'
        : fullPageCover
          ? 'framePresets.borderPages.wholeSheet'
          : 'framePresets.borderPages.otherPages',
    ),
  };
});

const setOnCover = (on: boolean) => {
  if (on === borderOnCover(props.element)) return;
  emit('update:element', withBorderOnCover(props.element, on));
};

// Legacy root-level border fields (older imports) are dropped so they can't add
// lines back on sides the preset leaves off
const applyPreset = (preset: BorderPreset) => {
  const box = applyBorderPreset(props.element.box, preset.id);
  const { border, borderWidth, borderStyle, borderColor, ...rest } = props.element;
  emit('update:element', { ...rest, box });
};

// Small swatch showing roughly what the preset looks like
const previewStyle = (preset: BorderPreset) => {
  const pens = preset.pens();
  const css = (side: (typeof BORDER_SIDES)[number]) => {
    const pen = getSidePen(pens, side);
    if (!pen) return 'none';
    const px = pen.lineStyle === 'Double' ? 3 : Math.max(1, Math.round(pen.lineWidth ?? 1));
    return `${px}px ${pen.lineStyle!.toLowerCase()} ${pen.lineColor}`;
  };
  // "None" keeps the dashed placeholder outline from CSS
  if (preset.id === 'none') return {};
  return {
    borderTop: css('top'),
    borderRight: css('right'),
    borderBottom: css('bottom'),
    borderLeft: css('left'),
  };
};
</script>

<style scoped>
/* Card, matching the property panel's other sections */
.frame-properties {
  margin-bottom: var(--prop-spacing-md);
  padding: var(--prop-spacing-sm);
  background-color: var(--prop-bg-secondary);
  border-radius: var(--prop-border-radius-md);
}

.frame-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.frame-card-head h5 {
  margin: 0;
  font-size: var(--prop-font-size-sm);
  font-weight: 600;
  color: var(--prop-text-primary, #374151);
}

.custom-badge {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(100, 64, 244, 0.1);
  font-size: 10px;
  font-weight: 600;
  color: var(--prop-border-focus, #6440f4);
}

.field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--prop-text-secondary, #6b7280);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 8px;
}

.preset-swatch {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 6px;
  background: #fff;
  border: 1px solid var(--prop-border-color, #e5e7eb);
  border-radius: 8px;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

.preset-swatch:hover {
  border-color: var(--prop-border-hover, #9ca3af);
  transform: translateY(-1px);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
}

.preset-swatch.active {
  border-color: var(--prop-border-focus, #6440f4);
  box-shadow: 0 0 0 2px rgba(100, 64, 244, 0.2);
}

.preset-swatch:focus-visible {
  outline: none;
  border-color: var(--prop-border-focus, #6440f4);
  box-shadow: var(--prop-focus-ring);
}

/* Small "page" the border is drawn on */
.preset-sample-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 44px;
  border-radius: 5px;
  background: var(--prop-bg-tertiary, #f3f4f6);
}

.preset-swatch.active .preset-sample-wrap {
  background: rgba(100, 64, 244, 0.08);
}

.preset-sample {
  display: block;
  width: 46px;
  height: 30px;
  box-sizing: border-box;
  background: #fff;
}

.preset-sample.is-none {
  border: 1px dashed #d1d5db;
  background: transparent;
}

.preset-name {
  font-size: 11px;
  line-height: 1.2;
  color: var(--prop-text-secondary, #6b7280);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.preset-swatch.active .preset-name {
  color: var(--prop-border-focus, #6440f4);
  font-weight: 600;
}

.border-pages-head {
  margin-top: 14px;
}

.border-page-option {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--prop-text-primary, #1c1b26);
  cursor: pointer;
}

.border-page-option input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: #6440f4;
}

.border-page-option.is-off {
  color: var(--prop-text-tertiary, #9ca3af);
  cursor: default;
}

.form-hint {
  margin: 10px 0 0;
  font-size: var(--prop-font-size-xs);
  color: var(--prop-text-tertiary);
}
</style>
