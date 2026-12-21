<template>
  <!-- The report server's templates as cards (Templates page): a click opens
       the template in the designer; ⋯ opens its menu (TemplateMenu). kind
       "default": a purple top and a "Default" badge, Open / Duplicate;
       "server" (the tenant's own): Open / Duplicate / Delete. The cards are
       TemplatePageCard, the same as "Start a new template" -->
  <div ref="gridRef" class="template-grid">
    <TemplatePageCard
      v-for="(template, index) in templates"
      :key="template.id"
      :kind="kind"
      :name="template.name"
      :meta="editedText(template)"
      :menu-open="menuRef?.openId === template.id"
      :menu-help="index === 0 ? 'template-actions' : undefined"
      :data-row-id="template.id"
      :data-cm-href="templateHref(template)"
      :data-cm-title="template.name"
      @open="openDefaultTemplate(template)"
      @menu="menuRef?.toggle($event, template)"
    />

    <!-- Cards while the next page loads -->
    <div v-for="n in skeletons" :key="'skeleton-' + n" class="skeleton-card" aria-hidden="true">
      <SkeletonBlock width="100%" height="var(--tp-preview-height)" radius="0" />
      <div class="skeleton-info">
        <SkeletonBlock width="70%" height="11px" />
        <SkeletonBlock width="45%" height="9px" />
      </div>
    </div>

    <TemplateMenu ref="menuRef" :kind="kind" />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useTemplates } from "@/composables/useTemplates";
import { useTemplateContextMenu } from "@/composables/useTemplateContextMenu";
import type { TemplateCard } from "@/types/template";
import SkeletonBlock from "@/components/common/SkeletonBlock.vue";
import TemplateMenu from "./TemplateMenu.vue";
import TemplatePageCard from "./TemplatePageCard.vue";

const props = withDefaults(
  defineProps<{
    templates: TemplateCard[];
    skeletons?: number;
    kind?: "default" | "server";
  }>(),
  { skeletons: 0, kind: "server" },
);

const { editedText, openDefaultTemplate } = useTemplates();
const menuRef = ref<InstanceType<typeof TemplateMenu> | null>(null);
// Right-click on a card: Open / Open in new tab / Copy link, Duplicate, Delete
const router = useRouter();
const templateHref = (template: TemplateCard) => router.resolve({ name: "designer", params: { id: template.id } }).href;
const gridRef = ref<HTMLElement | null>(null);
useTemplateContextMenu(gridRef, () => props.templates, () => menuRef.value, () => props.kind);
</script>

<style scoped>
/* As many columns as fit (the same columns as "Start a new template") */
.template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--tp-card-min-width), 1fr));
  gap: var(--tp-card-gap);
}
.skeleton-card {
  overflow: hidden;
  border-radius: var(--tp-card-radius);
  box-shadow: var(--tp-card-shadow);
  background: #ffffff;
}
.skeleton-info {
  display: grid;
  gap: 8px;
  padding: 12px 14px 14px;
}
</style>
