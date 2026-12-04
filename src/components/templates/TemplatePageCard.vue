<template>
  <!-- One template as a card (Templates page, both grids look the same): a
       small report page on top (coloured header, two figure boxes, a little
       table) in the app's purple, the name with ⋯, when it was edited. A
       default template stands on a deeper purple background with a "Default"
       badge; "blank" is the card that makes a new, empty template -->
  <article
    class="template-card"
    :class="{ 'is-default': kind === 'default', 'is-blank': kind === 'blank' }"
    role="button"
    tabindex="0"
    @click="emit('open')"
    @keydown.enter.self="emit('open')"
  >
    <div class="card-preview">
      <!-- An empty page with a dashed edge and a purple + on it -->
      <span v-if="kind === 'blank'" class="blank-page" aria-hidden="true">
        <span class="blank-plus"><Plus :size="22" :stroke-width="2.25" /></span>
      </span>
      <span v-else class="mini-page" aria-hidden="true">
        <span class="mp-head"><i /><i /></span>
        <span class="mp-boxes"><i /><i /></span>
        <span class="mp-table"><i /><i /><i /><i /><i /></span>
        <span class="mp-foot" />
      </span>
      <span v-if="kind === 'default'" class="default-badge">
        <Lock :size="11" :stroke-width="2.5" aria-hidden="true" />
        {{ t("reportCatalog.defaultTemplates.badge") }}
      </span>
    </div>
    <div class="card-info">
      <div class="card-title">
        <strong :title="name">{{ name }}</strong>
        <button
          v-if="kind !== 'blank'"
          type="button"
          class="more-button"
          data-template-menu
          :data-help="menuHelp"
          :class="{ open: menuOpen }"
          :aria-label="t('home.moreOptions')"
          aria-haspopup="menu"
          @click.stop="emit('menu', $event)"
          @keydown.enter.stop
        >
          <MoreVertical :size="16" :stroke-width="2.25" />
        </button>
      </div>
      <span class="card-meta">{{ meta }}</span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { Lock, MoreVertical, Plus } from "@lucide/vue";

defineProps<{
  kind: "default" | "server" | "blank";
  name: string;
  // The line under the name ("Edited today at 10:30", "An empty page")
  meta: string;
  menuOpen?: boolean;
  // data-help on the ⋯ button (the first card's, for the guides)
  menuHelp?: string;
}>();
const emit = defineEmits<{
  (e: "open"): void;
  (e: "menu", event: MouseEvent): void;
}>();
const { t } = useI18n();

</script>

<style scoped>
.template-card {
  /* Sizes and colours: styles/templates-page.css */
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  /* The only frame: the sections around the cards have none */
  border: 1px solid rgba(28, 27, 38, 0.09);
  border-radius: var(--tp-card-radius);
  background: #ffffff;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}
.template-card:hover,
.template-card:focus-visible {
  border-color: var(--tp-hover-border);
  box-shadow: var(--tp-hover-shadow);
  outline: none;
}

/* The top: a small report page standing on a cool light background (a
   little deeper for a default template) */
.card-preview {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: var(--tp-preview-height);
  overflow: hidden;
  background:
    radial-gradient(circle at 18% 10%, rgba(114, 87, 199, 0.06), transparent 60%),
    linear-gradient(160deg, var(--tp-preview-bg-from), var(--tp-preview-bg-to));
}
.is-default .card-preview {
  background:
    radial-gradient(circle at 18% 10%, rgba(114, 87, 199, 0.12), transparent 60%),
    linear-gradient(160deg, var(--tp-default-bg-from), var(--tp-default-bg-to));
}
.is-blank .card-preview {
  background:
    radial-gradient(circle at 50% 45%, rgba(114, 87, 199, 0.1), transparent 65%),
    linear-gradient(160deg, var(--tp-preview-bg-from), var(--tp-preview-bg-to));
}
.blank-page {
  display: grid;
  place-items: center;
  width: var(--tp-mini-page-width);
  height: var(--tp-mini-page-height);
  border: 1.5px dashed var(--tp-tint-line);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.85);
  box-sizing: border-box;
  transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
}
.template-card:hover .blank-page,
.template-card:focus-visible .blank-page {
  border-color: var(--tp-ink);
  transform: translateY(-3px) scale(1.04);
  box-shadow: 0 14px 30px rgba(114, 87, 199, 0.16);
}
.mini-page {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: var(--tp-mini-page-width);
  height: var(--tp-mini-page-height);
  padding: 0 0 8px;
  overflow: hidden;
  border-radius: 4px;
  background: #ffffff;
  box-shadow:
    0 1px 2px rgba(23, 20, 44, 0.08),
    0 8px 22px rgba(23, 20, 44, 0.1);
  box-sizing: border-box;
  transition: transform 0.22s ease, box-shadow 0.22s ease;
}
.template-card:hover .mini-page,
.template-card:focus-visible .mini-page {
  transform: translateY(-3px) scale(1.04);
  box-shadow:
    0 2px 4px rgba(23, 20, 44, 0.08),
    0 14px 30px rgba(23, 20, 44, 0.14);
}
.mini-page i {
  display: block;
  border-radius: 2px;
}
/* Header band with the title and a sub-line */
.mp-head {
  display: grid;
  gap: 4px;
  padding: 9px 9px 8px;
  background: linear-gradient(135deg, var(--tp-ink-light), var(--tp-ink));
}
.mp-head i:first-child {
  width: 70%;
  height: 5px;
  background: rgba(255, 255, 255, 0.95);
}
.mp-head i:last-child {
  width: 44%;
  height: 3px;
  background: rgba(255, 255, 255, 0.55);
}
/* Two figure boxes */
.mp-boxes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  padding: 0 9px;
}
.mp-boxes i {
  height: 18px;
  border-radius: 3px;
  background: var(--tp-tint);
  box-shadow: inset 0 2px 0 var(--tp-tint-line);
}
/* A little table: its heading row, then lines */
.mp-table {
  display: grid;
  gap: 3px;
  padding: 0 9px;
}
.mp-table i {
  height: 4px;
  background: var(--tp-table-line);
}
.mp-table i:first-child {
  height: 6px;
  background: var(--tp-table-head);
}
.mp-table i:nth-child(odd):not(:first-child) {
  background: var(--tp-table-line-alt);
}
.mp-foot {
  width: 34%;
  height: 3px;
  margin: auto 9px 0;
  border-radius: 2px;
  background: #e3e5ec;
}
.blank-plus {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--tp-ink-light), var(--tp-ink));
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(114, 87, 199, 0.35);
  transition: transform 0.22s ease;
}
.template-card:hover .blank-plus {
  transform: rotate(90deg);
}
.default-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  background: #ffffff;
  color: var(--tp-ink);
  font-size: 10.5px;
  font-weight: 700;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.1);
}

.card-info {
  padding: 11px 10px 12px 14px;
}
.card-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.card-title strong {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: #1c1b26;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.more-button {
  display: grid;
  flex: none;
  place-items: center;
  padding: 3px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: #8a84a3;
  cursor: pointer;
}
.more-button:hover,
.more-button.open {
  background: rgba(124, 92, 247, 0.1);
  color: #6440f4;
}
.card-meta {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: #8a84a3;
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  .mini-page {
    transition: none;
  }
}
</style>
