<template>
  <!-- The templateContent Base64 sent on save (PUT /v2/reports/{id}/edit),
       encoded from the current JRXML in the exact format the server expects -->
  <div class="b64">
    <div class="b64-header">
      <Binary :size="14" class="b64-icon" aria-hidden="true" />
      <strong class="b64-title">{{ t("jrxmlBase64.title") }}</strong>
      <span class="b64-note">{{ t("jrxmlBase64.hint") }}</span>
      <span v-if="base64" class="b64-count">{{ t("jrxmlBase64.length", { count: base64.length }) }}</span>
      <n-button type="default" size="small" :disabled="!base64" @click="copyBase64">
        <template #icon><Copy :size="13" /></template>
        {{ t("bottomPanel.copy") }}
      </n-button>
      <n-button type="primary" size="small" :disabled="!base64" @click="downloadBase64">
        <template #icon><Download :size="13" /></template>
        {{ t("bottomPanel.download") }}
      </n-button>
    </div>

    <pre v-if="base64" class="b64-code">{{ base64 }}</pre>
    <p v-else class="b64-empty">{{ t("bottomPanel.clickToGenerate") }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { NButton } from "naive-ui";
import { Binary, Copy, Download } from "@lucide/vue";
import { useFilesStore } from "@/stores/files";
import { useReportStore } from "@/stores/report";
import { toTemplateContentBase64 } from "@/services/helpers/templateContentHelpers";
import { downloadFile, safeFileName } from "@/utils/fileUtils";
import notification from "@/utils/notification";

const props = defineProps<{
  // Encoded only while the tab is open
  active: boolean;
}>();

const { t } = useI18n();
const reportStore = useReportStore();

const base64 = computed(() => {
  void reportStore.jrxmlVersion;
  if (!props.active || !reportStore.jrxmlContent) return "";
  return toTemplateContentBase64(reportStore.jrxmlContent);
});

async function copyBase64() {
  if (!base64.value) return;
  try {
    await navigator.clipboard.writeText(base64.value);
    notification.success(t("jrxmlBase64.copied"));
  } catch {
    notification.error(t("bottomPanel.copyFailed"));
  }
}

function downloadBase64() {
  if (!base64.value) return;
  downloadFile(
    base64.value,
    safeFileName(useFilesStore().currentFileName, " - base64.txt"),
    "text/plain;charset=utf-8",
  );
}
</script>

<style scoped>
.b64 {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  font-size: 12px;
  color: #1c1b26;
}

.b64-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid #e6e5ee;
}

.b64-icon {
  flex-shrink: 0;
  color: #6440f4;
}

.b64-title {
  white-space: nowrap;
}

.b64-note {
  flex: 1;
  min-width: 160px;
  color: #5b5a6b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.b64-count {
  padding: 2px 7px;
  border-radius: 6px;
  background: #f6f5fb;
  color: #5b5a6b;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.b64-code {
  flex: 1;
  margin: 0;
  padding: 12px;
  overflow: auto;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  user-select: text;
}

.b64-empty {
  margin: 0;
  padding: 16px 12px;
  color: #8a84a3;
}
</style>
