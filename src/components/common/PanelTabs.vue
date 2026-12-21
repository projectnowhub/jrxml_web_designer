<template>
  <!-- A segmented switch whose white highlight slides to the open tab
       (the side panels: Elements / Project Fields, Settings / AI Assistant) -->
  <div
    class="panel-tabs"
    :class="{ 'is-single': tabs.length === 1 }"
    role="tablist"
    :style="{ '--tab-count': tabs.length, '--tab-index': activeIndex }"
  >
    <span class="panel-tabs-indicator" aria-hidden="true"></span>
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      role="tab"
      class="panel-tab"
      :class="{ active: tab.id === modelValue }"
      :aria-selected="tab.id === modelValue"
      :data-help="tab.help"
      @click="emit('update:modelValue', tab.id)"
    >
      <component :is="tab.icon" v-if="tab.icon" :size="14" :stroke-width="2" aria-hidden="true" />
      <span class="panel-tab-label">{{ tab.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, type Component } from "vue";

interface PanelTab {
  id: string;
  label: string;
  icon?: Component;
  help?: string;
}

const props = defineProps<{ tabs: PanelTab[]; modelValue: string }>();
const emit = defineEmits<{ "update:modelValue": [id: string] }>();

const activeIndex = computed(() => Math.max(0, props.tabs.findIndex((tab) => tab.id === props.modelValue)));
</script>

<style scoped>
.panel-tabs {
  position: relative;
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(var(--tab-count), minmax(0, 1fr));
  padding: 3px;
  border-radius: 9px;
  background: #f1f0f6;
  border: 1px solid rgba(28, 27, 38, 0.05);
}

.panel-tabs-indicator {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / var(--tab-count));
  border-radius: 7px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.08);
  transform: translateX(calc(100% * var(--tab-index)));
  transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.panel-tab {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  /* Capitals, like every heading in the side panels */
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #6f6a7e;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.2s ease;
}

.panel-tab svg {
  flex-shrink: 0;
}

.panel-tab-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.panel-tab:hover {
  color: #1c1b26;
}

.panel-tab.active {
  color: #5b3ee0;
  font-weight: 650;
}

.panel-tab:focus-visible {
  outline: 2px solid #7c5cf7;
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .panel-tabs-indicator {
    transition: none;
  }
}
</style>
