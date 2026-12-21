<template>
  <!-- Templates page, top band (Google Docs' "Start a new document"): a Blank
       card (Create template) and the report server's default templates, in
       the same cards and columns as "My templates", one row; "See all" (only
       when some don't fit) shows every default template -->
  <section class="start-gallery" data-help="default-templates" :class="{ 'is-open': showAll }">
    <div class="gallery-head">
      <h2>{{ t("home.start.title") }}</h2>
      <button v-if="showAll || total > fitting" type="button" class="see-all" :aria-expanded="showAll" @click="showAll = !showAll">
        {{ showAll ? t("home.start.showLess") : t("home.start.seeAll", { total }) }}
        <ChevronDown class="see-all-icon" :size="15" :stroke-width="2.25" aria-hidden="true" />
      </button>
    </div>

    <div ref="rowRef" class="gallery-row">
      <!-- A new, empty template (made on the report server, then opened) -->
      <TemplatePageCard
        kind="blank"
        data-help="create-report"
        :name="t('home.start.blank')"
        :meta="t('home.start.blankMeta')"
        @open="emit('create')"
      />

      <TemplatePageCard
        v-for="template in shown"
        :key="template.id"
        kind="default"
        :data-row-id="template.id"
        :data-cm-href="templateHref(template)"
        :data-cm-title="template.name"
        :name="template.name"
        :meta="editedText(template)"
        :menu-open="menuRef?.openId === template.id"
        @open="openDefaultTemplate(template)"
        @menu="menuRef?.toggle($event, template)"
      />

      <!-- Cards while the default templates load -->
      <div v-for="n in skeletons" :key="'skeleton-' + n" class="skeleton-card" aria-hidden="true">
        <SkeletonBlock width="100%" height="var(--tp-preview-height)" radius="0" />
        <div class="skeleton-info">
          <SkeletonBlock width="70%" height="11px" />
          <SkeletonBlock width="45%" height="9px" />
        </div>
      </div>
    </div>

    <div v-if="grid.isError.value" class="gallery-failed" role="alert">
      {{ t("reportCatalog.defaultTemplates.loadFailed") }}
      <button type="button" @click="grid.refetch()">{{ t("myTemplates.tryAgain") }}</button>
    </div>

    <div v-if="showAll && grid.hasNextPage.value" class="gallery-more">
      <button type="button" :disabled="grid.isFetchingNextPage.value" @click="grid.fetchNextPage()">
        {{ t("reportCatalog.defaultTemplates.showMore", { shown: items.length, total }) }}
      </button>
    </div>

    <TemplateMenu ref="menuRef" kind="default" />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { ChevronDown } from "@lucide/vue";
import { defaultTemplateGridQuery } from "@/queries/reportCatalogQueries";
import { DEFAULT_TEMPLATE_PAGE_SIZE } from "@/constants/reportCatalogConstants";
import { useRouter } from "vue-router";
import { useTemplates } from "@/composables/useTemplates";
import { useTemplateContextMenu } from "@/composables/useTemplateContextMenu";
import type { ReportDefinitionSummary } from "@/types/reportCatalog";
import SkeletonBlock from "@/components/common/SkeletonBlock.vue";
import TemplateMenu from "./TemplateMenu.vue";
import TemplatePageCard from "./TemplatePageCard.vue";

// The cards' columns, read from styles/templates-page.css
const cssNumber = (name: string, fallback: number): number =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || fallback;

const emit = defineEmits<{ (e: "create"): void }>();
const { t } = useI18n();
const { editedText, openDefaultTemplate } = useTemplates();

// The default templates A to Z, a page at a time
const grid = useInfiniteQuery(
  defaultTemplateGridQuery({ isDefault: true, sort: "name", dir: "asc" }, DEFAULT_TEMPLATE_PAGE_SIZE),
);
const items = computed<ReportDefinitionSummary[]>(() => grid.data.value?.pages.flatMap((page) => page.items) ?? []);
const total = computed(() => {
  const pages = grid.data.value?.pages ?? [];
  return pages[pages.length - 1]?.total ?? 0;
});

// How many default templates fit in one row next to the Blank card
const rowRef = ref<HTMLElement | null>(null);
const columns = ref(5);
const fitting = computed(() => Math.max(1, columns.value - 1));
let observer: ResizeObserver | undefined;
onMounted(() => {
  if (!rowRef.value || typeof ResizeObserver === "undefined") return;
  observer = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    const CARD_MIN_WIDTH = cssNumber("--tp-card-min-width", 240);
    const CARD_GAP = cssNumber("--tp-card-gap", 24);
    columns.value = Math.max(1, Math.floor((width + CARD_GAP) / (CARD_MIN_WIDTH + CARD_GAP)));
  });
  observer.observe(rowRef.value);
});
onBeforeUnmount(() => observer?.disconnect());

// One row at first; every one when open
const showAll = ref(false);
const shown = computed(() => (showAll.value ? items.value : items.value.slice(0, fitting.value)));
const skeletons = computed(() => (grid.isPending.value ? Math.min(4, fitting.value) : 0));

const menuRef = ref<InstanceType<typeof TemplateMenu> | null>(null);
// Right-click on a default template's card: Open / Open in new tab / Copy link, Duplicate
const router = useRouter();
const templateHref = (template: ReportDefinitionSummary) =>
  router.resolve({ name: "designer", params: { id: template.id } }).href;
useTemplateContextMenu(rowRef, () => items.value, () => menuRef.value, () => "default");
</script>

<style scoped>
/* No panel around the cards (no card inside a card): a section of the page,
   lined up with "My templates" below */
.start-gallery {
  padding: 0;
}
.gallery-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 32px;
  margin-bottom: 18px;
}
h2 {
  margin: 0;
  color: #1c1b26;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.see-all {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: #45425a;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.see-all:hover {
  background: rgba(124, 92, 247, 0.08);
  color: #6440f4;
}
.see-all-icon {
  transition: transform 0.2s ease;
}
.is-open .see-all-icon {
  transform: rotate(180deg);
}

/* The same columns as "My templates" */
.gallery-row {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--tp-card-min-width), 1fr));
  gap: var(--tp-card-gap);
}
.skeleton-card {
  overflow: hidden;
  border: 1px solid rgba(28, 27, 38, 0.08);
  border-radius: var(--tp-card-radius);
  background: #ffffff;
}
.skeleton-info {
  display: grid;
  gap: 8px;
  padding: 12px 14px 14px;
}
.gallery-failed {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  color: #9b1c1c;
  font-size: 12px;
}
.gallery-failed button,
.gallery-more button {
  padding: 6px 12px;
  border: 1px solid #e6e5ee;
  border-radius: 8px;
  background: #ffffff;
  color: #45425a;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.gallery-failed button:hover,
.gallery-more button:hover:not(:disabled) {
  border-color: rgba(124, 92, 247, 0.45);
  color: #6440f4;
}
.gallery-more {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}
@media (max-width: 620px) {
  .start-gallery {
    padding: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .see-all-icon {
    transition: none;
  }
}
</style>
