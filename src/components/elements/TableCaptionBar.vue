<template>
  <!-- A table's title, drawn in the room above the table (as it prints) -->
  <div
    v-if="caption"
    class="table-caption"
    :class="{ 'is-empty': !label }"
    :style="style"
    :title="t('tableCaption.canvasHint')"
    @dblclick.stop="notification.info(t('tableCaption.canvasHint'))"
  >
    {{ label || t("tableCaption.emptyCanvas") }}
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useReportStore } from "@/stores/report";
import { resolveReportFont } from "@/config/fonts.config";
import { PDF_TEXT_LINE_HEIGHT } from "@/utils/elementUtils";
import { captionLineHeight, captionSpace, tableCaptionLabel, type CaptionedTable } from "@/utils/table/tableCaption";
import notification from "@/utils/notification";

const props = defineProps<{
  element: CaptionedTable;
  // More room above the table taken by something else (an open typed table's
  // column letters): the title goes above it
  lift?: number;
}>();

const { t } = useI18n();
const report = useReportStore();

const caption = computed(() => props.element.caption);
const label = computed(() => tableCaptionLabel(props.element));

const JUSTIFY = { Left: "flex-start", Center: "center", Right: "flex-end" } as const;

const style = computed(() => {
  const c = caption.value!;
  return {
    top: `${-(captionSpace(props.element) + (props.lift ?? 0))}px`,
    height: `${captionLineHeight(c)}px`,
    fontFamily: resolveReportFont(undefined),
    fontSize: `${c.fontSize}px`,
    fontWeight: c.bold ? 700 : 400,
    color: c.color,
    justifyContent: JUSTIFY[c.align],
    textAlign: c.align.toLowerCase() as "left" | "center" | "right",
    lineHeight: String(PDF_TEXT_LINE_HEIGHT),
  };
});
</script>

<style scoped>
.table-caption {
  position: absolute;
  left: 0;
  width: 100%;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  white-space: nowrap;
  box-sizing: border-box;
  pointer-events: auto;
}

.table-caption.is-empty {
  color: #9ca3af !important;
  font-style: italic;
}
</style>
