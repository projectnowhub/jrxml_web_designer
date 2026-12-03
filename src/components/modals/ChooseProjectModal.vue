<template>
  <!-- Asked before Preview PDF: which project the report is made for (a
       template has no project). The field shows the chosen project (the
       session's last choice at first), its list opens inside the popup, and
       Enter or one click goes on; the PDF window opens only once a project
       is chosen -->
  <Transition name="modal-pop">
    <div v-if="visible" class="cpm-overlay" @click.self="cancel" @keydown.stop="onKeydown">
      <div
        class="cpm-card"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
      >
        <div class="cpm-head">
          <span class="cpm-icon" aria-hidden="true"><FolderKanban :size="18" /></span>
          <div class="cpm-words">
            <h3 :id="titleId" class="cpm-title">{{ t("pdfPreview.ask.title") }}</h3>
            <p class="cpm-hint">{{ t("pdfPreview.ask.hint") }}</p>
          </div>
        </div>

        <ProjectPicker ref="pickerRef" inline :project="draft" @choose="draft = $event" />

        <div class="cpm-actions">
          <n-button @click="cancel">{{ t("common.cancel") }}</n-button>
          <n-button ref="goRef" type="primary" :disabled="!draft" @click="confirm">
            <template #icon><FileText :size="15" /></template>
            {{ t("pdfPreview.ask.go") }}
          </n-button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { nextTick, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import { NButton } from "naive-ui";
import { FileText, FolderKanban } from "@lucide/vue";
import ProjectPicker from "../common/ProjectPicker.vue";
import { useChosenProjectStore } from "@/stores/chosenProject";
import type { ReportProject } from "@/types/dataSource";

const props = defineProps<{ visible: boolean }>();

const emit = defineEmits<{
  "update:visible": [visible: boolean];
  // A project was chosen (and kept for the session): open the preview
  confirm: [];
}>();

const { t } = useI18n();
const chosenProject = useChosenProjectStore();
const titleId = `cpm-title-${useId()}`;

const pickerRef = ref<InstanceType<typeof ProjectPicker> | null>(null);
const goRef = ref<{ $el: HTMLElement } | null>(null);
// The project picked in this popup; kept for the session only on confirm
const draft = ref<ReportProject | null>(null);

// Opened: the last project in the field and the button focused (Enter goes
// on), or the list opened at once when there is none yet
watch(
  () => props.visible,
  async (open) => {
    if (!open) return;
    draft.value = chosenProject.project;
    await nextTick();
    if (draft.value) goRef.value?.$el.focus();
    else pickerRef.value?.openList();
  },
);

// A project picked from the list: the button is next, for Enter
watch(draft, async (project, before) => {
  if (!props.visible || !project || project.id === before?.id) return;
  await nextTick();
  goRef.value?.$el.focus();
});

function cancel() {
  emit("update:visible", false);
}

function confirm() {
  if (!draft.value) return;
  chosenProject.choose(draft.value);
  emit("update:visible", false);
  emit("confirm");
}

// Keys stay in the popup (the designer's shortcuts never act behind it);
// the open list keeps its own keys (it stops them itself)
function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    cancel();
  } else if (event.key === "Enter" && draft.value && (event.target as HTMLElement | null)?.tagName !== "BUTTON") {
    event.preventDefault();
    confirm();
  }
}
</script>

<style scoped>
.cpm-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(23, 20, 44, 0.45);
}

.cpm-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 560px;
  max-width: calc(100vw - 32px);
  padding: 20px;
  border-radius: 12px;
  background: #fff;
  box-shadow:
    0 18px 38px rgba(23, 20, 44, 0.18),
    0 2px 6px rgba(23, 20, 44, 0.08);
  box-sizing: border-box;
}

.cpm-head {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.cpm-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #f1edff;
  color: #6440f4;
}

.cpm-title {
  margin: 0 0 4px;
  font-size: 16px;
  font-weight: 600;
  color: #1c1b26;
}

.cpm-hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: #6b7280;
}

.cpm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
