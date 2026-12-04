<template>
  <!-- The report server's default templates (Report Definitions): read only,
       never renamed or deleted here. Drawn by the same cards / table as the
       user's own templates (kind "default"), following the page's one Grid
       / List switch (top of the Templates page): Open (or a click) shows one in the designer; Duplicate (asked
       first) has the server copy it into Templates (POST /v2/reports/copy) -->
  <section class="default-templates" :data-help="isDefault ? 'default-templates' : undefined">
    <!-- The title, then at the right Per page (List) and the page's own tools
         (the Grid / List switch, slot "tools") -->
    <div class="section-head">
      <h2>
        {{ t(`${textsKey}.title`) }}
        <span v-if="total" class="count">{{ total }}</span>
      </h2>
      <div class="head-tools">
        <PageSizeChoice
          v-if="view === 'list' && !isError"
          :model-value="listSize"
          :sizes="REPORT_DEFINITION_PAGE_SIZES"
          @update:model-value="chooseListSize"
        />
        <slot name="tools" />
      </div>
    </div>

    <div v-if="isError" class="load-failed" role="alert">
      <span>
        {{ t(`${textsKey}.loadFailed`) }}
        <small v-if="reason">{{ reason }}</small>
      </span>
      <button type="button" @click="refetch">{{ t("myTemplates.tryAgain") }}</button>
    </div>

    <!-- None (yet): the section stays, saying so -->
    <div v-else-if="isEmpty" class="no-records" role="status">
      <FileX2 :size="20" :stroke-width="1.75" aria-hidden="true" />
      <strong>{{ t("reportCatalog.noRecords") }}</strong>
      <span>{{ t(`${textsKey}.empty`) }}</span>
    </div>

    <template v-else-if="view === 'grid'">
      <TemplateGrid
        :kind="isDefault ? 'default' : 'server'"
        :templates="gridItems"
        :skeletons="gridSkeletons"
      />
      <div v-if="grid.hasNextPage.value && !grid.isFetching.value" class="show-more">
        <button type="button" @click="grid.fetchNextPage()">
          <ChevronDown :size="15" :stroke-width="2.25" aria-hidden="true" />
          {{ t("reportCatalog.defaultTemplates.showMore", { shown: gridItems.length, total }) }}
        </button>
      </div>
    </template>

    <template v-else>
      <TemplateList
        :kind="isDefault ? 'default' : 'server'"
        :templates="listChanging ? [] : listItems"
        :owner="t('reportCatalog.defaultTemplates.owner')"
        :sort="listSort"
        :dir="listDir"
        :skeletons="listSkeletons"
        :aria-busy="listChanging || list.isPending.value"
        @sort="sortList"
      />
      <PageNavigation
        v-if="total > listSize"
        class="pagination"
        :page="listPage"
        :page-size="listSize"
        :total="total"
        @update:page="listPage = $event"
      />
    </template>

  </section>
</template>

<script setup lang="ts">
// The report server's templates on the Templates page (rptadn_TenantReport):
// the default ones (isDefault, the first section) or the tenant's own
// (isDefault false, "Templates"); only isDefault is sent as a filter. Grid: A to Z, a page at a time ("Show more"). List: pages
// of 25 / 50 / 100 (Per page, remembered per browser for each section; the
// request asks for exactly that many), the Name / Last edited / Created
// headings sort (the server sorts). Hidden when there are none (and no
// failure to show).
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/vue-query";
import { ChevronDown, FileX2 } from "@lucide/vue";
import { defaultTemplateGridQuery, defaultTemplatePageQuery } from "@/queries/reportCatalogQueries";
import {
  DEFAULT_TEMPLATE_PAGE_SIZE,
  REPORT_DEFINITION_PAGE_SIZE,
  REPORT_DEFINITION_PAGE_SIZES,
} from "@/constants/reportCatalogConstants";
import { chosenTemplateView } from "@/composables/useTemplates";
import { useReportServerError } from "@/composables/useReportServerError";
import type { ReportDefinitionSort, ReportDefinitionSummary } from "@/types/reportCatalog";
import type { TemplateCard, TemplateSort, TemplateSortDirection } from "@/types/template";
import TemplateGrid from "./TemplateGrid.vue";
import TemplateList from "./TemplateList.vue";
import PageNavigation from "@/components/common/PageNavigation.vue";
import PageSizeChoice from "@/components/common/PageSizeChoice.vue";

// The list's rows a page, remembered per browser (one key per section)
const PAGE_SIZE_KEY_PREFIX = "templates.pageSize.";

// The list's columns as the server's sort fields
const SERVER_SORT: Record<TemplateSort, ReportDefinitionSort> = {
  name: "name",
  lastModified: "lastModifiedDate",
  createdAt: "createdDate",
};

const props = withDefaults(defineProps<{ isDefault?: boolean }>(), { isDefault: true });
const { t } = useI18n();
const route = useRoute();
// The section's title, hint and failure texts
const textsKey = computed(() => (props.isDefault ? "reportCatalog.defaultTemplates" : "reportCatalog.serverTemplates"));

// Grid / List: the page's one switch (the address's ?view=)
const view = computed(() => chosenTemplateView(route.query.view));

// A definition as the cards and the list show it: its creator on the server as the owner
const toCard = (item: ReportDefinitionSummary): TemplateCard => ({ ...item, owner: item.createdBy || undefined });

// Grid: A to Z, pages added with "Show more"
const grid = useInfiniteQuery(
  computed(() => ({
    ...defaultTemplateGridQuery(
      props.isDefault
        ? { isDefault: true, sort: "name", dir: "asc" }
        : { isDefault: false, sort: SERVER_SORT.lastModified, dir: "desc" },
      DEFAULT_TEMPLATE_PAGE_SIZE,
    ),
    enabled: view.value === "grid",
  })),
);
const gridItems = computed(() => grid.data.value?.pages.flatMap((page) => page.items).map(toCard) ?? []);
const gridTotal = computed(() => {
  const pages = grid.data.value?.pages ?? [];
  return pages[pages.length - 1]?.total ?? 0;
});
const gridSkeletons = computed(() =>
  grid.isPending.value
    ? 4
    : grid.isFetching.value && grid.hasNextPage.value
      ? Math.min(DEFAULT_TEMPLATE_PAGE_SIZE, gridTotal.value - gridItems.value.length)
      : 0,
);

// List: one page, sorted by a heading click
// The user's own templates: the last edited first (the one worked on most
// recently is usually the next one opened); the default templates, a small
// fixed set, A to Z
const listSort = ref<TemplateSort>(props.isDefault ? "name" : "lastModified");
const listDir = ref<TemplateSortDirection>(props.isDefault ? "asc" : "desc");
const listPage = ref(1);
const pageSizeKey = PAGE_SIZE_KEY_PREFIX + (props.isDefault ? "default" : "server");
const listSize = ref<number>(storedListSize());

function storedListSize(): number {
  try {
    const size = Number(localStorage.getItem(pageSizeKey));
    return (REPORT_DEFINITION_PAGE_SIZES as readonly number[]).includes(size) ? size : REPORT_DEFINITION_PAGE_SIZE;
  } catch {
    return REPORT_DEFINITION_PAGE_SIZE;
  }
}

// Another Per page: back to page 1
function chooseListSize(size: number) {
  if (size === listSize.value) return;
  listSize.value = size;
  listPage.value = 1;
  try {
    localStorage.setItem(pageSizeKey, String(size));
  } catch {
    // Remembering is only a convenience
  }
}

const list = useQuery(
  computed(() => ({
    ...defaultTemplatePageQuery({
      isDefault: props.isDefault,
      sort: SERVER_SORT[listSort.value],
      dir: listDir.value,
      page: listPage.value,
      size: listSize.value,
    }),
    enabled: view.value === "list",
    placeholderData: keepPreviousData,
  })),
);
const listItems = computed(() => list.data.value?.items.map(toCard) ?? []);
// Another sort, page or Per page on its way: the last page's rows give way to
// skeleton rows (as many as were shown, at least 4) until it arrives, so it's
// clear the list is being fetched; the headings and page bar stay
const listChanging = computed(() => list.isPlaceholderData.value && list.isFetching.value);
const listSkeletons = computed(() =>
  list.isPending.value ? 4 : listChanging.value ? Math.max(4, Math.min(listItems.value.length, listSize.value)) : 0,
);

function sortList(column: TemplateSort) {
  if (listSort.value === column) listDir.value = listDir.value === "asc" ? "desc" : "asc";
  else {
    listSort.value = column;
    listDir.value = column === "name" ? "asc" : "desc";
  }
  listPage.value = 1;
}

const active = computed(() => (view.value === "grid" ? grid : list));
const total = computed(() => (view.value === "grid" ? gridTotal.value : (list.data.value?.total ?? 0)));
const isError = computed(() => active.value.isError.value);
const reason = useReportServerError(computed(() => active.value.error.value));
const refetch = () => void active.value.refetch();
// Loaded, and there are none: "No records found" (the section is always shown)
const isEmpty = computed(
  () =>
    !active.value.isPending.value &&
    !active.value.isFetching.value &&
    (view.value === "grid" ? gridItems.value : listItems.value).length === 0,
);
</script>

<style scoped>
.default-templates {
  margin-top: 26px;
}
.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 32px;
  margin-bottom: 18px;
}
.head-tools {
  display: flex;
  align-items: center;
  gap: 14px;
}
h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: #1c1b26;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.count {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(100, 64, 244, 0.1);
  color: #6440f4;
  font-size: 11px;
  font-weight: 700;
}
.pagination {
  margin-top: 12px;
}
.load-failed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid #fde2e2;
  border-radius: 10px;
  background: #fff7f7;
  color: #9b1c1c;
  font-size: 12px;
}
.no-records {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 28px 16px;
  border: 1px solid rgba(28, 27, 38, 0.09);
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.04);
  color: #6e6a80;
  font-size: 12px;
  text-align: center;
}
.no-records svg {
  color: #a7a3b8;
  margin-bottom: 2px;
}
.no-records strong {
  color: #1c1b26;
  font-size: 13px;
}
.load-failed small {
  display: block;
  margin-top: 3px;
  color: #8a84a3;
  font-size: 11px;
}
.load-failed button,
.show-more button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid #e6e5ee;
  border-radius: 8px;
  background: #ffffff;
  color: #45425a;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.load-failed button:hover,
.show-more button:hover {
  border-color: rgba(124, 92, 247, 0.45);
  color: #6440f4;
}
.show-more {
  display: flex;
  justify-content: center;
  margin-top: 12px;
}
</style>
