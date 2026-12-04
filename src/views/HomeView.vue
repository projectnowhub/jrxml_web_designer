<template>
  <!-- Templates (home), like Google Docs: start a new one (Blank or a
       default template), then the user's own templates -->
  <div class="home-content">
    <StartTemplateGallery @create="createTemplate" />

    <!-- The tenant's own templates on the report server (isDefault false) -->
    <DefaultTemplateSection :is-default="false" class="my-templates">
      <template #tools>
        <!-- Grid / List -->
        <div class="view-toggle" data-help="template-view" role="radiogroup" :aria-label="t('myTemplates.view')">
          <button
            v-for="option in VIEWS"
            :key="option"
            type="button"
            role="radio"
            :aria-checked="view === option"
            :class="{ active: view === option }"
            :title="t(`myTemplates.views.${option}`)"
            :aria-label="t(`myTemplates.views.${option}`)"
            @click="setView(option)"
          >
            <component :is="option === 'grid' ? LayoutGrid : List" :size="16" :stroke-width="2.25" />
          </button>
        </div>
      </template>
    </DefaultTemplateSection>
  </div>
</template>

<script setup lang="ts">
// Templates (home), like Google Docs: "Start a new template" (Blank = Create
// template, made on the report server at once and opened in the designer; the
// report server's default templates: look, preview, duplicate), then "My
// templates" (the tenant's own) with the Grid / List switch.
import { computed, onBeforeUnmount, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { LayoutGrid, List } from "@lucide/vue";
import { TEMPLATE_VIEW_KEY, chosenTemplateView } from "@/composables/useTemplates";
import { useHelpStore } from "@/stores/help";
import DefaultTemplateSection from "@/components/templates/DefaultTemplateSection.vue";
import StartTemplateGallery from "@/components/templates/StartTemplateGallery.vue";

const { t } = useI18n();
// Create template: the designer makes it on the server at once ("Untitled
// Template N", a name no template has) and opens it at /designer/<id>
const createTemplate = () => router.push({ name: "designer" });

// The page's one Grid / List switch: in the address (?view=) and remembered
const VIEWS = ["grid", "list"] as const;
const route = useRoute();
const router = useRouter();
const view = computed(() => chosenTemplateView(route.query.view));
function setView(option: (typeof VIEWS)[number]) {
  try {
    localStorage.setItem(TEMPLATE_VIEW_KEY, option);
  } catch {
    // Remembering is only a convenience
  }
  const { page: _page, defaultView: _old, ...rest } = route.query;
  router.replace({ query: { ...rest, view: option } });
}

// First visit: a short tour of the home page (once per browser)
const help = useHelpStore();
let tourTimer: ReturnType<typeof setTimeout> | undefined;
onMounted(() => {
  tourTimer = setTimeout(() => help.startTourOnce("home"), 600);
});
onBeforeUnmount(() => {
  clearTimeout(tourTimer);
  if (help.tourId === "home") help.endTour();
});
</script>

<style scoped>
/* A white panel with the same edges, corners and inside space as "Start a
   new template" above (StartTemplateGallery), so both line up */
.my-templates {
  margin-top: var(--tp-panel-gap);
  padding: var(--tp-panel-padding);
  border: 1px solid var(--tp-panel-border);
  border-radius: var(--tp-panel-radius);
  background: var(--tp-panel-bg);
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.04);
}
@media (max-width: 620px) {
  .my-templates {
    margin-top: 20px;
    padding: 18px 16px 20px;
    border-radius: 12px;
  }
}
.view-toggle {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: #f1f0f6;
}
.view-toggle button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 28px;
  border: 0;
  border-radius: 7px;
  background: none;
  color: #8a84a3;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.view-toggle button:hover {
  color: #6440f4;
}
.view-toggle button.active {
  background: #ffffff;
  color: #6440f4;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.12);
}
</style>
