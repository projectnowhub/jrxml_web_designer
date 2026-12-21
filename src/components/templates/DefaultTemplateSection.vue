<template>
  <!-- The report server's templates (default or the tenant's own) in the
       page's one Grid / List view: 100 at a time, the next 100 asked for
       when the end is reached (the Grid: the page scrolled to it; the List:
       its own box). The List draws only the rows in view -->
  <section class="default-templates" :data-help="isDefault ? 'default-templates' : undefined">
    <!-- The title, then at the right the page's own tools (the Grid / List
         switch, slot "tools") -->
    <div class="section-head">
      <h2>
        {{ t(`${textsKey}.title`) }}
        <span v-if="total" class="count">{{ total }}</span>
      </h2>
      <div class="head-tools">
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

    <TemplateGrid
      v-else-if="view === 'grid'"
      :kind="isDefault ? 'default' : 'server'"
      :templates="sorting ? [] : items"
      :skeletons="skeletons"
    />

    <TemplateList
      v-else
      :kind="isDefault ? 'default' : 'server'"
      :templates="sorting ? [] : items"
      :owner="t('reportCatalog.defaultTemplates.owner')"
      :sort="sort"
      :dir="dir"
      :skeletons="skeletons"
      :aria-busy="pages.isFetching.value"
      @sort="sortBy"
      @end="showMore"
    />

    <!-- Grid (the page scrolls): invisible; near the screen, the next 100
         are loaded. The List scrolls in its own box and says when its end
         is reached ("end") -->
    <div v-if="view === 'grid'" ref="markerRef" class="load-marker" aria-hidden="true" />
  </section>
</template>

<script setup lang="ts">
// The report server's templates on the Templates page (rptadn_TenantReport):
// the default ones (isDefault) or the tenant's own (isDefault false, "My
// templates"). One list for both views, TEMPLATE_SCROLL_PAGE_SIZE at a time,
// the next page loaded at the end (Grid: useLoadMoreOnScroll; List: "end"); the List's Name / Last edited /
// Created headings sort it (the server sorts), the Grid shows the same order.
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/vue-query";
import { FileX2 } from "@lucide/vue";
import { defaultTemplateGridQuery } from "@/queries/reportCatalogQueries";
import { TEMPLATE_SCROLL_PAGE_SIZE } from "@/constants/reportCatalogConstants";
import { chosenTemplateView } from "@/composables/useTemplates";
import { useReportServerError } from "@/composables/useReportServerError";
import { useLoadMoreOnScroll } from "@/composables/useLoadMoreOnScroll";
import type { ReportDefinitionSort, ReportDefinitionSummary } from "@/types/reportCatalog";
import type { TemplateCard, TemplateSort, TemplateSortDirection } from "@/types/template";
import TemplateGrid from "./TemplateGrid.vue";
import TemplateList from "./TemplateList.vue";

// The list's columns as the server's sort fields
const SERVER_SORT: Record<TemplateSort, ReportDefinitionSort> = {
  name: "name",
  lastModified: "lastModifiedDate",
  createdAt: "createdDate",
};
// Skeleton rows / cards while the first page or the next one loads
const SKELETONS = 4;

const props = withDefaults(defineProps<{ isDefault?: boolean }>(), { isDefault: true });
const { t } = useI18n();
const route = useRoute();
// The section's title and failure texts
const textsKey = computed(() => (props.isDefault ? "reportCatalog.defaultTemplates" : "reportCatalog.serverTemplates"));

// Grid / List: the page's one switch (the address's ?view=)
const view = computed(() => chosenTemplateView(route.query.view));

// A definition as the cards and the list show it: its creator on the server as the owner
const toCard = (item: ReportDefinitionSummary): TemplateCard => ({ ...item, owner: item.createdBy || undefined });

// The user's own templates: the last edited first; the default ones A to Z
const sort = ref<TemplateSort>(props.isDefault ? "name" : "lastModified");
const dir = ref<TemplateSortDirection>(props.isDefault ? "asc" : "desc");

const pages = useInfiniteQuery(
  computed(() => ({
    ...defaultTemplateGridQuery(
      { isDefault: props.isDefault, sort: SERVER_SORT[sort.value], dir: dir.value },
      TEMPLATE_SCROLL_PAGE_SIZE,
    ),
    placeholderData: keepPreviousData,
  })),
);
const items = computed(() => pages.data.value?.pages.flatMap((page) => page.items).map(toCard) ?? []);
const total = computed(() => {
  const all = pages.data.value?.pages ?? [];
  return all[all.length - 1]?.total ?? 0;
});
// Another sort on its way: the old rows give way to skeletons until it arrives
const sorting = computed(() => pages.isPlaceholderData.value && pages.isFetching.value);
const skeletons = computed(() =>
  pages.isPending.value || sorting.value || pages.isFetchingNextPage.value ? SKELETONS : 0,
);

function sortBy(column: TemplateSort) {
  if (sort.value === column) dir.value = dir.value === "asc" ? "desc" : "asc";
  else {
    sort.value = column;
    dir.value = column === "name" ? "asc" : "desc";
  }
}

// The end of the list reached: the next 100
const markerRef = ref<HTMLElement | null>(null);
const hasMore = () => pages.hasNextPage.value && !pages.isError.value;
const loadMore = () => void pages.fetchNextPage();
// The List's box scrolled to its end (or not filled): the next 100; while a
// request is on its way, as soon as it is done
let moreAsked = false;
function showMore(): void {
  if (!hasMore()) return;
  if (pages.isFetching.value) moreAsked = true;
  else loadMore();
}
watch(
  () => pages.isFetching.value,
  (fetching) => {
    if (fetching || !moreAsked) return;
    moreAsked = false;
    showMore();
  },
);
useLoadMoreOnScroll({
  marker: markerRef,
  hasMore,
  loading: () => pages.isFetching.value,
  loadMore,
});

const isError = computed(() => pages.isError.value && !items.value.length);
const reason = useReportServerError(computed(() => pages.error.value));
const refetch = () => void pages.refetch();
// Loaded, and there are none: "No records found" (the section is always shown)
const isEmpty = computed(() => !pages.isPending.value && !pages.isFetching.value && items.value.length === 0);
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
.load-failed button {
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
.load-failed button:hover {
  border-color: rgba(124, 92, 247, 0.45);
  color: #6440f4;
}
.load-marker {
  height: 1px;
}
</style>
