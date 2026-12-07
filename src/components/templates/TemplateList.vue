<template>
  <!-- The report server's templates as a table (Templates page, List): a row
       click (or its name, a link) opens the template; the Name / Last edited /
       Created headings sort; Actions = icon buttons run by TemplateMenu. kind
       "default": a "Default" badge by the name, Duplicate; "server" (the
       tenant's own): Duplicate and Delete. The table scrolls in its own box
       (as tall as the screen allows, the heading row stays on top); only the
       rows in view are drawn (useVirtualList), empty rows above / below keep
       it its full height; scrolled near its end it emits "end" (more shown) -->
  <div ref="wrapRef" class="template-table-wrap" :style="boxStyle" @scroll.passive="checkEnd">
    <table class="template-table">
      <thead ref="headRef">
        <tr>
          <th v-for="column in COLUMNS" :key="column" :class="['col-' + column]" :aria-sort="ariaSort(column)">
            <button type="button" class="sort-head" :class="{ active: sort === column }" @click="emit('sort', column)">
              {{ t(`myTemplates.columns.${column}`) }}
              <component
                :is="sort === column ? (dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown"
                :size="13"
                :stroke-width="2.25"
                aria-hidden="true"
              />
            </button>
          </th>
          <th class="col-owner">{{ t("myTemplates.columns.owner") }}</th>
          <th class="col-actions">{{ t("myTemplates.columns.actions") }}</th>
        </tr>
      </thead>
      <tbody ref="bodyRef">
        <tr v-if="padTop" class="spacer-row" aria-hidden="true"><td colspan="5" :style="{ height: padTop + 'px' }" /></tr>
        <tr
          v-for="row in shownRows"
          :key="row.template.id"
          :ref="(el) => measure(el as Element | null)"
          :data-index="row.index"
          :data-row-id="row.template.id"
          :data-cm-href="templateHref(row.template)"
          :data-cm-title="row.template.name"
          class="template-row"
          tabindex="0"
          @click="open(row.template)"
          @keydown.enter.self="open(row.template)"
        >
          <td class="col-name">
            <span class="name-cell">
              <span class="file-icon">
                <component :is="LayoutTemplate" :size="16" :stroke-width="2.25" aria-hidden="true" />
              </span>
              <!-- The name is a link (Ctrl / middle click: a new tab); the
                   whole row opens it too -->
              <a
                class="name-link"
                :href="templateHref(row.template)"
                tabindex="-1"
                @click="openFromLink($event, row.template)"
              >{{ row.template.name }}</a>
              <span v-if="isDefault" class="default-badge">
                <Lock :size="11" :stroke-width="2.5" aria-hidden="true" />
                {{ t("reportCatalog.defaultTemplates.badge") }}
              </span>
            </span>
          </td>
          <td class="col-lastModified">{{ dateText(row.template.lastModified) }}</td>
          <td class="col-createdAt">{{ dateText(row.template.createdAt) }}</td>
          <td class="col-owner">{{ ownerOf(row.template) }}</td>
          <td class="col-actions">
            <div class="row-actions">
              <button
                v-for="action in kind === 'server' ? SERVER_ACTIONS : DEFAULT_ACTIONS"
                :key="action.key"
                type="button"
                class="action-button"
                :class="'is-' + action.key"
                :title="actionLabel(action.key)"
                :aria-label="`${actionLabel(action.key)}: ${row.template.name}`"
                @click.stop="menuRef?.run(action.key, row.template)"
                @keydown.enter.stop
              >
                <component :is="action.icon" :size="16" :stroke-width="2.25" aria-hidden="true" />
              </button>
            </div>
          </td>
        </tr>
        <tr v-if="padBottom" class="spacer-row" aria-hidden="true"><td colspan="5" :style="{ height: padBottom + 'px' }" /></tr>
        <tr v-for="n in skeletons" :key="'skeleton-' + n" class="skeleton-row" aria-hidden="true">
          <td class="col-name"><i class="skeleton-line wide" /></td>
          <td class="col-lastModified"><i class="skeleton-line" /></td>
          <td class="col-createdAt"><i class="skeleton-line" /></td>
          <td class="col-owner"><i class="skeleton-line" /></td>
          <td class="col-actions" />
        </tr>
      </tbody>
    </table>
    <TemplateMenu ref="menuRef" :kind="kind" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Copy, LayoutTemplate, Lock, Trash2 } from "@lucide/vue";
import { useTemplates } from "@/composables/useTemplates";
import { useVirtualList } from "@/composables/useVirtualList";
import { useTemplateContextMenu } from "@/composables/useTemplateContextMenu";
import type { TemplateCard, TemplateSortDirection, TemplateSort } from "@/types/template";
import TemplateMenu from "./TemplateMenu.vue";

const props = withDefaults(
  defineProps<{
    templates: TemplateCard[];
    // Shown when a template names no owner of its own
    owner: string;
    sort: TemplateSort;
    dir: TemplateSortDirection;
    skeletons?: number;
    kind?: "default" | "server";
  }>(),
  { skeletons: 0, kind: "server" },
);
const emit = defineEmits<{ (e: "sort", column: TemplateSort): void; (e: "end"): void }>();

const { t } = useI18n();
const router = useRouter();
const { dateText, openDefaultTemplate } = useTemplates();

const isDefault = computed(() => props.kind === "default");
const ownerOf = (template: TemplateCard) => template.owner || props.owner;
const actionLabel = (key: string) => t(`home.menu.${key}`);
const open = (template: TemplateCard) => openDefaultTemplate(template);
const templateHref = (template: TemplateCard) => router.resolve({ name: "designer", params: { id: template.id } }).href;
// A plain click opens it here (the row's own click); Ctrl / ⌘ / Shift / middle
// click leave it to the browser (a new tab or window)
function openFromLink(event: MouseEvent, template: TemplateCard): void {
  event.stopPropagation();
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  open(template);
}

const COLUMNS: TemplateSort[] = ["name", "lastModified", "createdAt"];
// No Open button: the name (a link) and the row open the template. Default
// templates: Duplicate; the tenant's own also Delete (run by TemplateMenu)
const DEFAULT_ACTIONS = [{ key: "duplicate", icon: Copy }] as const;
const SERVER_ACTIONS = [...DEFAULT_ACTIONS, { key: "delete", icon: Trash2 }] as const;
const menuRef = ref<InstanceType<typeof TemplateMenu> | null>(null);
// Right-click on a row: Open / Open in new tab / Copy link, Duplicate, Delete
const wrapRef = ref<HTMLElement | null>(null);
useTemplateContextMenu(wrapRef, () => props.templates, () => menuRef.value, () => props.kind);

// Only the rows in view in the table's box (and a few around them) are drawn
const ROW_HEIGHT = 53;
// How near its end the box must be scrolled for more rows to be shown
const END_MARGIN = 80;
const bodyRef = ref<HTMLElement | null>(null);
const headRef = ref<HTMLElement | null>(null);
const { items, totalSize, measure, scrollMargin } = useVirtualList({
  scrollElement: wrapRef,
  count: () => props.templates.length,
  rowHeight: ROW_HEIGHT,
  scrollMargin: () => headRef.value?.offsetHeight ?? 0,
});

// Scrolled to (near) the end of the box, or the rows don't fill it yet: "end"
function checkEnd(): void {
  const box = wrapRef.value;
  if (box && box.scrollTop + box.clientHeight >= box.scrollHeight - END_MARGIN) emit("end");
}
// The box ends on a whole row (never half a row cut at its bottom): as many
// whole rows as fit in the screen less LIST_SPACE (at least LIST_MIN_HEIGHT),
// under the heading row; --tp-list-max-height is only the fallback
const LIST_SPACE = 240;
const LIST_MIN_HEIGHT = 320;
const boxHeight = ref(0);
const boxStyle = computed(() => (boxHeight.value ? { maxHeight: `${boxHeight.value}px` } : undefined));
function fitBox(): void {
  const box = wrapRef.value;
  if (!box) return;
  // Measured from row to row (a row's own box leaves out the line shared
  // with the next one, so its height is a pixel short and the error added
  // up to a cut row), and the heading as where row 0 starts in the box
  const rows = box.querySelectorAll<HTMLElement>(".template-row");
  const first = rows[0];
  const second = rows[1];
  const row = first && second ? second.getBoundingClientRect().top - first.getBoundingClientRect().top : ROW_HEIGHT;
  const index = Number(first?.dataset.index ?? 0);
  const head = first
    ? first.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientTop + box.scrollTop - index * row
    : (headRef.value?.getBoundingClientRect().height ?? 0);
  if (row <= 0) return;
  const room = Math.max(LIST_MIN_HEIGHT, window.innerHeight - LIST_SPACE) - head;
  const borders = box.offsetHeight - box.clientHeight;
  boxHeight.value = Math.floor(head + Math.max(1, Math.floor(room / row)) * row + borders);
}

// Another sort: back to the top of the box
watch(
  () => [props.sort, props.dir],
  () => wrapRef.value?.scrollTo({ top: 0 }),
);
// New rows drawn, or the box / its rows changed size (the window resized or
// zoomed out): when the rows don't fill the box there is no scrollbar to
// reach the end with, so it asks for more until they do (or there are none)
const checkSoon = () => requestAnimationFrame(checkEnd);
watch(
  () => [props.templates.length, props.skeletons],
  () => {
    fitBox();
    checkSoon();
  },
  { flush: "post" },
);
let sizeWatcher: ResizeObserver | undefined;
onMounted(() => {
  fitBox();
  checkSoon();
  window.addEventListener("resize", fitBox);
  if (typeof ResizeObserver === "undefined" || !wrapRef.value) return;
  sizeWatcher = new ResizeObserver(checkSoon);
  sizeWatcher.observe(wrapRef.value);
  if (wrapRef.value.firstElementChild) sizeWatcher.observe(wrapRef.value.firstElementChild);
});
onBeforeUnmount(() => {
  sizeWatcher?.disconnect();
  window.removeEventListener("resize", fitBox);
});
const shownRows = computed(() =>
  items.value
    .filter((item) => props.templates[item.index])
    .map((item) => ({ index: item.index, template: props.templates[item.index] as TemplateCard })),
);
const padTop = computed(() => Math.max(0, (items.value[0]?.start ?? scrollMargin()) - scrollMargin()));
const padBottom = computed(() => {
  const last = items.value[items.value.length - 1];
  return last ? Math.max(0, totalSize.value - (last.end - scrollMargin())) : 0;
});

const ariaSort = (column: TemplateSort) =>
  props.sort !== column ? "none" : props.dir === "asc" ? "ascending" : "descending";
</script>

<style scoped>
.template-table-wrap {
  /* Its own scroll box: as tall as the screen allows, then the rows scroll */
  max-height: var(--tp-list-max-height);
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid rgba(28, 27, 38, 0.09);
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.05);
}
.template-table {
  width: 100%;
  min-width: 640px;
  border-collapse: collapse;
  font-size: 12.5px;
}
th,
td {
  padding: 0 14px;
  text-align: left;
  white-space: nowrap;
}
th {
  position: sticky;
  top: 0;
  z-index: 1;
  height: 42px;
  border-bottom: 1px solid #e6e5ee;
  background: #fafafc;
  color: #6e6a80;
  font-size: 11.5px;
  font-weight: 600;
}
td {
  height: 52px;
  border-bottom: 1px solid #f0eff5;
  color: #6e6a80;
}
tbody tr:last-child td {
  border-bottom: 0;
}
.col-name {
  width: 44%;
}
.col-actions {
  width: 1%;
  text-align: center;
}
.sort-head {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 6px;
  margin-left: -6px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.sort-head:hover {
  background: rgba(124, 92, 247, 0.08);
  color: #6440f4;
}
.sort-head.active {
  color: #1c1b26;
}
.spacer-row td {
  padding: 0;
  border: 0;
}
.template-row {
  cursor: pointer;
  transition: background 0.14s ease;
}
.template-row:hover,
.template-row:focus-visible {
  background: rgba(124, 92, 247, 0.05);
  outline: none;
}
.name-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
/* The name: plain text (a link underneath, for a new tab), no underline */
.name-link {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #1c1b26;
  font-weight: 600;
  text-decoration: none;
}
.file-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: rgba(124, 92, 247, 0.1);
  color: #6440f4;
}
.default-badge {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 999px;
  background: #f4f3f8;
  color: #6e6a80;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.row-actions {
  display: inline-flex;
  gap: 2px;
}
/* Each action its colour (the same in the cards' menu): Open purple, Rename
   blue, Duplicate green, Delete red; a light tint of it on hover */
.action-button {
  --action: #6440f4;
  --action-tint: rgba(100, 64, 244, 0.1);
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 7px;
  background: none;
  color: var(--action);
  cursor: pointer;
  transition: background 0.14s ease;
}
.action-button.is-rename {
  --action: #2f6fdf;
  --action-tint: rgba(47, 111, 223, 0.1);
}
.action-button.is-duplicate {
  --action: #16936a;
  --action-tint: rgba(22, 147, 106, 0.1);
}
.action-button.is-delete {
  --action: #e5484d;
  --action-tint: rgba(229, 72, 77, 0.1);
}
.action-button:hover,
.action-button:focus-visible {
  background: var(--action-tint);
  outline: none;
}
.skeleton-line {
  display: block;
  width: 60%;
  height: 9px;
  border-radius: 4px;
  background: linear-gradient(90deg, #f1f0f6 25%, #f8f7fc 50%, #f1f0f6 75%);
  background-size: 200% 100%;
  animation: skeleton-shine 1.2s ease-in-out infinite;
}
.skeleton-line.wide {
  width: 45%;
}
@keyframes skeleton-shine {
  to {
    background-position: -200% 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .skeleton-line {
    animation: none;
  }
}
</style>
