<template>
  <!-- A project picked from the CDP projects: a field that opens a searchable
       list (Preview PDF: the project the report is made for; the picture
       chooser: whose photos). A template has no project. The list comes from
       the CDP backend a page at a time while it is scrolled, and draws only
       the rows in view. `inline`: the list opens in place under the field,
       pushing what follows down (the Preview PDF question), never floating
       outside its holder. -->
  <div ref="rootEl" class="hpp-select" :class="{ 'is-open': open, 'is-inline': inline }" @keydown="onKeydown">
    <button
      ref="fieldEl"
      type="button"
      class="hpp-field"
      :class="{ 'is-empty': !project }"
      :title="project ? shownName : undefined"
      :aria-label="t('projectPicker.label')"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="toggleOpen"
    >
      <FolderKanban class="hpp-label-icon" :size="15" aria-hidden="true" />
      <span class="hpp-label-name">{{ project ? shownName : t("projectPicker.choose") }}</span>
      <!-- Let go of the chosen project (a span: a button can't hold a button) -->
      <span
        v-if="clearLabel && project"
        class="hpp-clear"
        role="button"
        tabindex="0"
        :title="clearLabel"
        :aria-label="clearLabel"
        @click.stop="emit('clear')"
        @keydown.enter.stop.prevent="emit('clear')"
        @keydown.space.stop.prevent="emit('clear')"
      >
        <X :size="14" aria-hidden="true" />
      </span>
      <ChevronDown class="hpp-caret" :class="{ 'is-open': open, 'has-clear': clearLabel && project }" :size="15" aria-hidden="true" />
    </button>

    <Transition name="menu-pop">
      <div v-if="open" class="hpp-menu" :class="{ 'is-inline': inline }">
        <label class="hpp-search">
          <Search class="hpp-search-icon" :size="14" aria-hidden="true" />
          <input
            ref="searchEl"
            v-model="query"
            class="hpp-search-input"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            :aria-controls="listId"
            :aria-activedescendant="rows.length ? optionId(pointer) : undefined"
            :placeholder="t('reportData.searchProjects')"
            :aria-label="t('reportData.searchProjects')"
          />
        </label>

        <div
          :id="listId"
          ref="scrollEl"
          class="hpp-scroll"
          role="listbox"
          :aria-label="t('projectPicker.label')"
          :aria-busy="listLoading"
        >
          <div class="hpp-rows" :style="{ height: `${totalSize}px` }">
            <div
              v-for="item in items"
              :id="optionId(item.index)"
              :key="rows[item.index]?.id ?? item.index"
              class="hpp-option"
              :class="{ 'is-pointed': item.index === pointer }"
              role="option"
              :aria-selected="isChosen(rows[item.index])"
              :title="rows[item.index]?.name"
              :style="{ transform: `translateY(${item.start}px)`, height: `${ROW_HEIGHT}px` }"
              @mousedown.prevent
              @mousemove="pointer = item.index"
              @click="choose(rows[item.index])"
            >
              <!-- One choice: a round mark -->
              <span class="hpp-check is-radio" :class="{ 'is-on': isChosen(rows[item.index]) }">
                <span v-if="isChosen(rows[item.index])" class="hpp-dot" aria-hidden="true"></span>
              </span>
              <span class="hpp-name">{{ rows[item.index]?.name }}</span>
              <span class="hpp-code">{{ rows[item.index]?.code }}</span>
            </div>
          </div>
        </div>

        <!-- Under the rows: loading the next page, a failure, or nothing found -->
        <div v-if="listLoading" class="hpp-status" role="status">
          <LoaderCircle class="hpp-spinner spinning" :size="14" aria-hidden="true" />
          {{ t("reportData.loadingProjects") }}
        </div>
        <div v-else-if="failed" class="hpp-status is-failed" role="alert">
          {{ t("reportData.projectsLoadFailed") }}
          <button type="button" class="hpp-retry" @mousedown.prevent @click="retry">
            {{ t("reportData.retry") }}
          </button>
        </div>
        <div v-else-if="!rows.length && !list.hasNextPage.value" class="hpp-status">
          {{ query.trim() ? t("reportData.noProjectMatch") : t("reportData.noProjectsAvailable") }}
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useQueries } from "@tanstack/vue-query";
import { ChevronDown, FolderKanban, LoaderCircle, Search, X } from "@lucide/vue";
import { matchesSearch, projectQuery, useProjectList } from "@/queries/projectQueries";
import { useVirtualList } from "@/composables/useVirtualList";
import type { ProjectSummary, ReportProject } from "@/types/dataSource";

// Height of one row in the list (the virtual list needs it fixed)
const ROW_HEIGHT = 34;
// The next page is asked for when this many rows are left below the view
const LOAD_AHEAD = 8;

const props = defineProps<{
  project: ReportProject | null;
  // The list opens in place under the field (nothing floating)
  inline?: boolean;
  // Shows an ✕ inside the field that lets go of the chosen project (its tooltip)
  clearLabel?: string;
}>();

const emit = defineEmits<{
  // The project picked (clicking the chosen one keeps it)
  choose: [project: ReportProject];
  // The ✕ clicked
  clear: [];
}>();

const { t } = useI18n();

const rootEl = ref<HTMLElement | null>(null);
const fieldEl = ref<HTMLButtonElement | null>(null);
const searchEl = ref<HTMLInputElement | null>(null);
const scrollEl = ref<HTMLElement | null>(null);
const listId = `hpp-list-${useId()}`;
const optionId = (index: number) => `${listId}-${index}`;

const open = ref(false);
// What is typed: the loaded projects are searched in the browser
const query = ref("");
// The row the keyboard (or the mouse) points at
const pointer = ref(0);

// The projects, a page of 30 at a time (TanStack Query, the CDP app's infinite
// list; kept fresh for 5 minutes, like its project list), and those matching
// the search (while searching, the rest of the pages load too)
const list = useProjectList(query, open);

// The chosen project, for its latest name and code (a project seen on a list
// page is already in the cache)
const chosenQueries = useQueries({ queries: computed(() => (props.project ? [projectQuery(props.project.id)] : [])) });
const chosenData = computed(() => chosenQueries.value[0]?.data ?? null);

// The chosen project when it isn't on the loaded pages yet comes first, so
// the list shows it at once while the rest loads
const chosenFirst = computed<ProjectSummary[]>(() => {
  const project = props.project;
  if (!project || props.inline || list.projects.value.some((p) => p.id === project.id)) return [];
  const row = { id: project.id, name: shownName.value, code: chosenData.value?.projectId ?? "" };
  return matchesSearch(row, query.value) ? [row] : [];
});
const rows = computed(() => [...chosenFirst.value, ...list.matching.value]);
const listLoading = computed(() => list.isFetching.value);
const failed = computed(() => list.isError.value);

const { items, totalSize, scrollToIndex } = useVirtualList({
  scrollElement: scrollEl,
  count: () => rows.value.length,
  rowHeight: ROW_HEIGHT,
});

// After a failure, page one again (or the page that failed)
const retry = () => list.refetch();

// Scrolled near the end of what is loaded: the next page
watch(items, (shown) => {
  const last = shown[shown.length - 1];
  const nearEnd = !!last && last.index >= rows.value.length - 1 - LOAD_AHEAD;
  if (open.value && nearEnd && list.hasNextPage.value && !list.isFetching.value && !failed.value) {
    list.fetchNextPage();
  }
});

// Another search: back to its first row
watch(query, () => {
  pointer.value = 0;
  scrollEl.value?.scrollTo({ top: 0 });
});

async function openList() {
  open.value = true;
  document.addEventListener("pointerdown", onOutsidePointer, true);
  await nextTick();
  searchEl.value?.focus();
  // The chosen project pointed at and in view (when it is on the loaded pages)
  const chosen = rows.value.findIndex((row) => isChosen(row));
  if (chosen >= 0) {
    pointer.value = chosen;
    scrollToIndex(chosen);
  }
}

function closeList(focusField = false) {
  if (!open.value) return;
  open.value = false;
  query.value = "";
  document.removeEventListener("pointerdown", onOutsidePointer, true);
  if (focusField) fieldEl.value?.focus();
}

const toggleOpen = () => (open.value ? closeList() : openList());

// The Preview PDF question opens the list at once when nothing is chosen yet
defineExpose({ openList });

function onOutsidePointer(event: PointerEvent) {
  if (!rootEl.value?.contains(event.target as Node)) closeList();
}

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onOutsidePointer, true);
});

function movePointer(to: number) {
  if (!rows.value.length) return;
  pointer.value = Math.max(0, Math.min(rows.value.length - 1, to));
  scrollToIndex(pointer.value);
}

// The list's keys stay here, so the designer's own shortcuts (arrows nudge,
// Esc closes the popup) don't act behind it
function onKeydown(event: KeyboardEvent) {
  if (!open.value) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openList();
    }
    return;
  }
  const page = Math.max(1, Math.floor((scrollEl.value?.clientHeight ?? ROW_HEIGHT) / ROW_HEIGHT) - 1);
  const moves: Record<string, () => void> = {
    ArrowDown: () => movePointer(pointer.value + 1),
    ArrowUp: () => movePointer(pointer.value - 1),
    PageDown: () => movePointer(pointer.value + page),
    PageUp: () => movePointer(pointer.value - page),
    Enter: () => choose(rows.value[pointer.value]),
    Escape: () => closeList(true),
  };
  const move = moves[event.key];
  if (move) {
    event.preventDefault();
    event.stopPropagation();
    move();
  } else if (event.key === "Tab") {
    closeList();
  }
}

const isChosen = (project: ProjectSummary | undefined) => !!project && project.id === props.project?.id;

// The chosen project's name: the latest one read once the project is loaded
const shownName = computed(() => chosenData.value?.projectTitle || props.project?.name || "");

function choose(project: ProjectSummary | undefined) {
  if (!project) return;
  if (!isChosen(project)) emit("choose", { id: project.id, name: project.name });
  closeList(true);
}

</script>

<style scoped>
.hpp-select {
  position: relative;
  flex: 0 1 260px;
  width: 260px;
  min-width: 160px;
  margin: 0;
}

.hpp-field {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 32px;
  padding: 5px 8px 5px 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #f9fafb;
  color: #1f2937;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  box-sizing: border-box;
  transition: border-color 0.14s ease, box-shadow 0.14s ease;
}

.hpp-field:focus-visible,
.hpp-select.is-open .hpp-field {
  border-color: #c4b5fd;
  outline: none;
  box-shadow: 0 0 0 3px rgba(100, 64, 244, 0.15);
}

.hpp-field.is-empty {
  color: #6b7280;
  font-weight: 400;
}

/* The list is wider than the field so long project names fit. Same card
   as the account menu and the File menu */
.hpp-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 320px;
  min-width: 100%;
  padding: 8px;
  border: 1px solid rgba(28, 27, 38, 0.1);
  border-radius: 12px;
  background: #fff;
  box-shadow:
    0 18px 38px rgba(23, 20, 44, 0.16),
    0 2px 6px rgba(23, 20, 44, 0.08);
  box-sizing: border-box;
}

.hpp-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 1px solid #e6e5ee;
  border-radius: 8px;
  background: #f9fafb;
  transition: border-color 0.14s ease, box-shadow 0.14s ease;
}

.hpp-search:focus-within {
  border-color: #c4b5fd;
  box-shadow: 0 0 0 3px rgba(100, 64, 244, 0.12);
}

.hpp-search-icon {
  flex-shrink: 0;
  color: #9ca3af;
}

.hpp-search-input {
  flex: 1;
  min-width: 0;
  height: 30px;
  border: none;
  background: transparent;
  color: #1c1b26;
  font: inherit;
  font-size: 12.5px;
  outline: none;
}

/* In place: the field takes its holder's width and the list opens under
   it in the page flow (its holder grows), never floating over anything */
.hpp-select.is-inline {
  flex: none;
  width: 100%;
  min-width: 0;
}

.hpp-select.is-inline .hpp-field {
  min-height: 38px;
  font-size: 13.5px;
}

.hpp-menu.is-inline {
  position: static;
  margin-top: 6px;
  width: 100%;
  box-shadow: 0 2px 6px rgba(23, 20, 44, 0.06);
}

.hpp-menu.is-inline .hpp-scroll {
  max-height: 15rem;
}

.hpp-scroll {
  max-height: 18rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.hpp-rows {
  position: relative;
  width: 100%;
}

.hpp-option {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-width: 0;
  padding: 0 8px;
  border-radius: 6px;
  color: #45425a;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  box-sizing: border-box;
  transition: background 0.14s ease;
}

.hpp-option.is-pointed {
  background: rgba(124, 92, 247, 0.08);
  color: #1c1b26;
}

.hpp-status {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 2px;
  color: #77718a;
  font-size: 12.5px;
}

.hpp-status.is-failed {
  color: #b42318;
}

.hpp-retry {
  margin-left: auto;
  padding: 3px 8px;
  border: 1px solid #e6e5ee;
  border-radius: 6px;
  background: #fff;
  color: #6440f4;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.hpp-retry:hover {
  background: #f5f3ff;
}

.hpp-label-icon {
  flex-shrink: 0;
  color: #6440f4;
}

.hpp-field.is-empty .hpp-label-icon {
  color: #9ca3af;
}

.hpp-label-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hpp-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 15px;
  height: 15px;
  border: 1.5px solid rgba(28, 27, 38, 0.22);
  border-radius: 4px;
  transition: background 0.14s ease, border-color 0.14s ease;
  background: #fff;
  color: #fff;
  box-sizing: border-box;
}

.hpp-check.is-radio {
  border-radius: 50%;
}

.hpp-check.is-radio.is-on {
  border-color: #7c5cf7;
  background: #fff;
}

.hpp-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #7c5cf7;
}

.hpp-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hpp-code {
  flex-shrink: 0;
  color: #77718a;
  font-size: 11px;
  font-weight: 500;
}

.hpp-spinner {
  flex-shrink: 0;
  color: #6440f4;
}

.hpp-clear {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-left: auto;
  border-radius: 6px;
  color: #8a84a3;
  cursor: pointer;
}
.hpp-clear:hover,
.hpp-clear:focus-visible {
  outline: none;
  background: #fef2f2;
  color: #dc2626;
}
.hpp-caret.has-clear {
  margin-left: 2px;
}

.hpp-caret {
  flex-shrink: 0;
  margin-left: auto;
  color: #6b7280;
  transition: transform 0.15s ease;
}

.hpp-caret.is-open {
  transform: rotate(180deg);
}

.spinning {
  animation: hpp-spin 0.9s linear infinite;
}

@keyframes hpp-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .spinning {
    animation: none;
  }
}
</style>
