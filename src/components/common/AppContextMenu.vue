<template>
  <!-- The app's own right-click menu everywhere (the CDP app's context menu):
       the browser's menu only with Shift + right-click, inside [data-cm-native]
       or on text selected outside a field. Sections, nearest first: Edit (in a
       text field), the link (Open / Open in new tab / Copy link on anything
       with data-cm-href), the scopes around the target (useContextMenuScope,
       e.g. a template's Duplicate / Delete), then Back / Forward / Reload page
       / Fullscreen app / Copy page link. The designer's canvas keeps its own
       menu (it handles the event itself). It never takes the focus, so a text
       field keeps its selection; arrows / Enter / Esc work while it is open -->
  <Teleport to="body">
    <Transition name="menu-pop">
      <div
        v-if="menu"
        ref="menuRef"
        class="app-context-menu"
        role="menu"
        :style="{ left: menu.x + 'px', top: menu.y + 'px' }"
        @contextmenu.prevent
        @mousedown.prevent
      >
        <template v-for="(section, s) in menu.sections" :key="s">
          <div v-if="s > 0" class="acm-divider" role="separator" />
          <div v-if="section.title" class="acm-title">{{ section.title }}</div>
          <button
            v-for="item in section.items"
            :key="item.id"
            type="button"
            role="menuitem"
            tabindex="-1"
            class="acm-item"
            :class="{ 'is-danger': item.danger, 'is-active': flatItems[active] === item }"
            :disabled="item.disabled"
            @mouseenter="active = flatItems.indexOf(item)"
            @click="choose(item)"
          >
            <component :is="item.icon" v-if="item.icon" :size="15" :stroke-width="2" aria-hidden="true" />
            <span v-else class="acm-icon-space" aria-hidden="true" />
            <span class="acm-label">{{ item.label }}</span>
            <span v-if="item.keys" class="acm-keys">{{ item.keys }}</span>
          </button>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeft, ArrowRight, ArrowUpRight, ExternalLink, Link, Link2, Maximize2, Minimize2, RotateCw } from "@lucide/vue";
import notification from "@/utils/notification";
import { contextMenuScopeChain } from "@/composables/useContextMenuScope";
import { findTextFieldElement, shouldUseBrowserMenu } from "@/utils/contextMenu/menuFallthrough";
import { textFieldMenuItems } from "@/utils/contextMenu/textFieldMenuItems";
import type { AppMenuContext, AppMenuItem, AppMenuSection } from "@/types/contextMenu";

// What the open menu acts on gets data-cm-active (highlighted) while it is open
const HIGHLIGHT_SELECTOR = "[data-row-id], [data-cm-highlight], [data-cm-href]";
const ACTIVE_ATTR = "data-cm-active";
const WINDOW_MARGIN = 8;

const { t } = useI18n();
const router = useRouter();
const route = useRoute();

const menu = ref<{ x: number; y: number; sections: AppMenuSection[] } | null>(null);
const menuRef = ref<HTMLElement | null>(null);
const active = ref(-1);
let highlighted: HTMLElement | null = null;

const flatItems = computed(() => menu.value?.sections.flatMap((section) => section.items) ?? []);

// The nearest `data-cm-title` (a card's, a row's name) heads its section
const titleNear = (el: Element | null): string | undefined =>
  el?.closest<HTMLElement>("[data-cm-title]")?.dataset.cmTitle || undefined;

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notification.success(t("appContextMenu.linkCopied"));
  } catch {
    notification.error(t("appContextMenu.copyFailed"));
  }
}

// Vue Router keeps the neighbouring entries in history.state
const historyState = () => (window.history.state ?? {}) as { back?: unknown; forward?: unknown };

function linkItems(ctx: AppMenuContext): AppMenuItem[] {
  const href = ctx.navHref;
  if (!href) return [];
  const absolute = new URL(href, window.location.origin).href;
  return [
    { id: "open", label: t("appContextMenu.open"), icon: ArrowUpRight, run: () => void router.push(href) },
    {
      id: "open-new-tab",
      label: t("appContextMenu.openNewTab"),
      icon: ExternalLink,
      run: () => void window.open(absolute, "_blank", "noopener,noreferrer"),
    },
    { id: "copy-link", label: t("appContextMenu.copyLink"), icon: Link2, run: () => void copyText(absolute) },
  ];
}

function globalItems(): AppMenuItem[] {
  const state = historyState();
  const fullscreen = !!document.fullscreenElement;
  return [
    { id: "back", label: t("appContextMenu.back"), icon: ArrowLeft, keys: "Alt+←", disabled: !state.back, run: () => router.back() },
    {
      id: "forward",
      label: t("appContextMenu.forward"),
      icon: ArrowRight,
      keys: "Alt+→",
      disabled: !state.forward,
      run: () => router.forward(),
    },
    { id: "reload", label: t("appContextMenu.reloadPage"), icon: RotateCw, keys: "F5", run: () => window.location.reload() },
    fullscreen
      ? { id: "fullscreen", label: t("appContextMenu.exitFullscreen"), icon: Minimize2, run: () => void document.exitFullscreen() }
      : {
          id: "fullscreen",
          label: t("appContextMenu.fullscreenApp"),
          icon: Maximize2,
          run: () => void document.documentElement.requestFullscreen().catch(() => undefined),
        },
    { id: "copy-page-link", label: t("appContextMenu.copyPageLink"), icon: Link, run: () => void copyText(window.location.href) },
  ];
}

// Sections nearest first; an id met again further out is left out, and
// neighbouring sections with the same title become one
function buildSections(target: Element): AppMenuSection[] {
  const field = findTextFieldElement(target);
  const navEl = target.closest<HTMLElement>("[data-cm-href]");
  const ctx: AppMenuContext = {
    target,
    rowId: target.closest<HTMLElement>("[data-row-id]")?.dataset.rowId,
    navHref: navEl?.dataset.cmHref,
    field,
  };
  const raw: AppMenuSection[] = [];
  if (field) raw.push({ title: t("appContextMenu.editHeading"), items: textFieldMenuItems(field, t) });
  raw.push({ title: titleNear(navEl), items: linkItems(ctx) });
  for (const scope of contextMenuScopeChain(target)) {
    raw.push({ title: scope.title?.(ctx) ?? titleNear(target), items: scope.provider(ctx) });
  }
  raw.push({ items: globalItems() });

  const seen = new Set<string>();
  const sections: AppMenuSection[] = [];
  for (const section of raw) {
    const items = section.items.filter((item) => !seen.has(item.id));
    items.forEach((item) => seen.add(item.id));
    if (!items.length) continue;
    const last = sections[sections.length - 1];
    if (last && section.title && last.title === section.title) last.items.push(...items);
    else sections.push({ title: section.title, items });
  }
  return sections;
}

function open(event: MouseEvent, target: Element): void {
  close();
  const sections = buildSections(target);
  if (!sections.length) return;
  // A keyboard-made right-click (the Menu key) says 0,0: under the target instead
  let x = event.clientX;
  let y = event.clientY;
  if (x === 0 && y === 0) {
    const rect = target.getBoundingClientRect();
    x = rect.left;
    y = rect.bottom;
  }
  menu.value = { x, y, sections };
  active.value = -1;
  highlighted = target.closest<HTMLElement>(HIGHLIGHT_SELECTOR);
  highlighted?.setAttribute(ACTIVE_ATTR, "");
  nextTick(() => {
    const el = menuRef.value;
    if (!el || !menu.value) return;
    const { width, height } = el.getBoundingClientRect();
    menu.value = {
      ...menu.value,
      x: Math.max(WINDOW_MARGIN, Math.min(x, window.innerWidth - width - WINDOW_MARGIN)),
      y: Math.max(WINDOW_MARGIN, y + height > window.innerHeight - WINDOW_MARGIN ? y - height : y),
    };
  });
}

function close(): void {
  if (!menu.value) return;
  menu.value = null;
  highlighted?.removeAttribute(ACTIVE_ATTR);
  highlighted = null;
}

function choose(item: AppMenuItem): void {
  if (item.disabled) return;
  close();
  item.run();
}

// Shift + right-click: the browser's own menu everywhere, the canvas included
// (nothing below gets the event)
function onContextMenuCapture(event: MouseEvent): void {
  if (event.shiftKey) {
    close();
    event.stopPropagation();
  }
}

function onContextMenu(event: MouseEvent): void {
  if (menuRef.value?.contains(event.target as Node)) {
    event.preventDefault();
    return;
  }
  const selectionText = window.getSelection()?.toString() ?? "";
  if (shouldUseBrowserMenu(event, selectionText)) {
    close();
    return;
  }
  event.preventDefault();
  open(event, event.target as Element);
}

function onPointerDown(event: MouseEvent): void {
  if (menu.value && !menuRef.value?.contains(event.target as Node)) close();
}

function moveActive(step: number): void {
  const items = flatItems.value;
  if (!items.length) return;
  let next = active.value;
  for (let i = 0; i < items.length; i++) {
    next = (next + step + items.length) % items.length;
    if (!items[next]?.disabled) break;
  }
  active.value = next;
}

// While it is open the keys belong to it (designer shortcuts never act behind it)
function onKeyDown(event: KeyboardEvent): void {
  if (!menu.value) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") moveActive(event.key === "ArrowDown" ? 1 : -1);
  else if (event.key === "Enter") {
    const item = flatItems.value[active.value];
    if (item) choose(item);
    else close();
  } else if (event.key === "Escape") close();
  else {
    close();
    return;
  }
  event.preventDefault();
  event.stopPropagation();
}

function onScroll(event: Event): void {
  if (menu.value && !menuRef.value?.contains(event.target as Node)) close();
}

watch(() => route.fullPath, close);

onMounted(() => {
  window.addEventListener("contextmenu", onContextMenuCapture, true);
  document.addEventListener("contextmenu", onContextMenu);
  document.addEventListener("mousedown", onPointerDown, true);
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", close);
  window.addEventListener("blur", close);
});

onBeforeUnmount(() => {
  close();
  window.removeEventListener("contextmenu", onContextMenuCapture, true);
  document.removeEventListener("contextmenu", onContextMenu);
  document.removeEventListener("mousedown", onPointerDown, true);
  window.removeEventListener("keydown", onKeyDown, true);
  window.removeEventListener("scroll", onScroll, true);
  window.removeEventListener("resize", close);
  window.removeEventListener("blur", close);
});
</script>

<style>
/* On the body (not scoped): a white card like the designer's own menus */
.app-context-menu {
  position: fixed;
  z-index: 10050;
  min-width: 220px;
  max-width: 300px;
  padding: 6px;
  border: 1px solid rgba(28, 27, 38, 0.12);
  border-radius: 10px;
  background: #ffffff;
  box-shadow:
    0 1px 2px rgba(23, 20, 44, 0.08),
    0 8px 24px -4px rgba(23, 20, 44, 0.16),
    0 24px 48px -12px rgba(23, 20, 44, 0.2);
  user-select: none;
}
.acm-title {
  overflow: hidden;
  padding: 6px 8px 4px;
  color: #8a84a3;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}
.acm-divider {
  height: 1px;
  margin: 5px 4px;
  background: #ece9f3;
}
.acm-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 30px;
  padding: 5px 8px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: #1c1b26;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.acm-item svg {
  flex-shrink: 0;
  color: #6e6a80;
}
.acm-icon-space {
  width: 15px;
  flex-shrink: 0;
}
.acm-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.acm-keys {
  flex-shrink: 0;
  color: #8a84a3;
  font-size: 11.5px;
}
.acm-item.is-active:not(:disabled) {
  background: rgba(100, 64, 244, 0.08);
}
.acm-item.is-active:not(:disabled) svg {
  color: #6440f4;
}
.acm-item:disabled {
  cursor: default;
  opacity: 0.45;
}
/* Delete is red all the time */
.acm-item.is-danger,
.acm-item.is-danger svg {
  color: #dc2626;
}
.acm-item.is-danger.is-active:not(:disabled) {
  background: rgba(220, 38, 38, 0.08);
}
.acm-item.is-danger.is-active svg {
  color: #dc2626;
}
/* What the open menu acts on (a template row or card) */
[data-cm-active]:not(tr) {
  outline: 2px solid #6440f4;
  outline-offset: 2px;
}
tr[data-cm-active] > td {
  background: rgba(124, 92, 247, 0.08);
}
</style>
