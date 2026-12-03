<template>
  <!-- The regions every save sends (PUT /v2/reports/{id}/edit), worked out from
       the current JRXML exactly as the save does: one band each on the server -->
  <div class="rg">
    <div class="rg-header">
      <Layers :size="14" class="rg-icon" aria-hidden="true" />
      <strong class="rg-title">{{ t("reportBands.regions.title", { count: plan.regions.length }) }}</strong>
      <span class="rg-note">{{ t("reportBands.regions.hint") }}</span>
      <n-button type="default" size="small" @click="copyRegions">
        <template #icon><Copy :size="13" /></template>
        {{ t("bottomPanel.copy") }}
      </n-button>
      <n-button type="primary" size="small" @click="downloadRegions">
        <template #icon><Download :size="13" /></template>
        {{ t("bottomPanel.download") }}
      </n-button>
    </div>

    <div class="rg-body">
      <div class="rg-list">
        <div v-for="(region, index) in plan.regions" :key="index" class="rg-region">
          <div class="rg-region-head">
            <span class="rg-number">{{ index + 1 }}</span>
            <span class="rg-mono rg-band">{{ plan.regionBands[index]?.band }}</span>
            <span class="rg-kind" :class="{ 'is-rows': region.tabulated }">
              {{ t(region.tabulated ? "reportBands.regions.rows" : "reportBands.regions.record") }}
            </span>
          </div>
          <dl class="rg-rows">
            <dt>{{ t("reportBands.regions.collection") }}</dt>
            <dd class="rg-mono">{{ region.collectionPath ?? t("reportBands.regions.projectRecord") }}</dd>
            <dt>{{ t("reportBands.regions.attributes", region.attributes.length) }}</dt>
            <dd class="rg-mono">
              <div v-for="attribute in region.attributes" :key="attribute">{{ attribute }}</div>
            </dd>
            <dt>{{ t("reportBands.regions.tables") }}</dt>
            <dd>
              <template v-if="plan.regionBands[index]?.tables.length">
                <div v-for="table in plan.regionBands[index]!.tables" :key="table">
                  {{ plan.tableNames.get(table) ?? table }} <span class="rg-muted rg-mono">({{ table }})</span>
                </div>
              </template>
              <span v-else class="rg-muted">{{
                t(index === 0 && isDefaultRegion(region) ? "reportBands.regions.defaultRegion" : "reportBands.regions.detailsOnly")
              }}</span>
            </dd>
          </dl>
        </div>
      </div>
      <div class="rg-json">
        <div class="rg-json-title">{{ t("reportBands.regions.jsonTitle") }}</div>
        <pre class="rg-code">{{ regionsJson }}</pre>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { NButton } from "naive-ui";
import { Copy, Download, Layers } from "@lucide/vue";
import { useFilesStore } from "@/stores/files";
import { downloadFile, safeFileName } from "@/utils/fileUtils";
import { useQuery } from "@tanstack/vue-query";
import { useReportStore } from "@/stores/report";
import notification from "@/utils/notification";
import { entitiesQuery } from "@/queries/dataSourceQueries";
import { toEditTemplatePlan } from "@/services/helpers/templateContentHelpers";
import { EMPTY_TEMPLATE_REGION } from "@/constants/reportCatalogConstants";
import type { CreateTemplateRegion } from "@/types/reportCatalog";

const props = defineProps<{
  // Worked out only while the tab is shown
  active: boolean;
}>();

const { t } = useI18n();
const reportStore = useReportStore();

// The regions the next save sends (the entity list places tables of other
// entities; without it only the project's lists), rebuilt with the JRXML
const { data: entityList } = useQuery(entitiesQuery());
const plan = computed(() => {
  void reportStore.jrxmlVersion;
  if (!props.active) return toEditTemplatePlan("");
  return toEditTemplatePlan(reportStore.jrxmlContent, entityList.value ?? []);
});

const isDefaultRegion = (region: CreateTemplateRegion) =>
  !region.tabulated && region.attributes.join() === EMPTY_TEMPLATE_REGION.attributes.join();

// Exactly the `regions` of the edit request
const regionsJson = computed(() => JSON.stringify(plan.value.regions, null, 2));

// Saved straight to the computer as "<template name> - regions.json"
function downloadRegions() {
  downloadFile(regionsJson.value, safeFileName(useFilesStore().currentFileName, " - regions.json"));
}

async function copyRegions() {
  try {
    await navigator.clipboard.writeText(regionsJson.value);
    notification.success(t("reportBands.copied"));
  } catch {
    notification.error(t("bottomPanel.copyFailed"));
  }
}
</script>

<style scoped>
.rg {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  font-size: 12px;
  color: #1c1b26;
}

.rg-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid #e6e5ee;
}

.rg-icon {
  color: #6440f4;
}

.rg-title {
  white-space: nowrap;
}

.rg-note {
  flex: 1;
  min-width: 0;
  color: #5b5a6b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rg-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(280px, 3fr) 2fr;
}

.rg-list {
  overflow: auto;
  padding: 10px 12px 12px;
  border-right: 1px solid #e6e5ee;
}

.rg-json {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 10px 12px 12px;
}

.rg-json-title {
  margin-bottom: 6px;
  font-weight: 600;
  color: #5b5a6b;
}

.rg-region {
  margin: 0 0 10px;
  padding: 8px 10px;
  border: 1px solid #ecebf2;
  border-radius: 10px;
  background: #fff;
}

.rg-region-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.rg-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #f1edfe;
  color: #6440f4;
  font-weight: 700;
  font-size: 11px;
}

.rg-band {
  font-weight: 600;
}

.rg-kind {
  margin-left: auto;
  padding: 1px 8px;
  border-radius: 999px;
  background: #f6f5fb;
  color: #5b5a6b;
  font-size: 11px;
}

.rg-kind.is-rows {
  background: #ecfdf5;
  color: #047857;
}

.rg-rows {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 16px;
  margin: 4px 0 0;
}

.rg-rows dt {
  color: #6f6a7e;
}

.rg-rows dd {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}

.rg-muted {
  color: #8a84a3;
}

.rg-mono {
  font-family: "Consolas", "Monaco", "Courier New", monospace;
}

.rg-code {
  flex: 1;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid #ecebf2;
  border-radius: 8px;
  background: #f6f5fb;
  overflow: auto;
  line-height: 1.5;
  white-space: pre;
  font-family: "Consolas", "Monaco", "Courier New", monospace;
}
</style>
