// The project picked for Preview PDF (the project the report is made for) and
// for the picture chooser's project photos. A template has no project: every
// project has the same fields, so it is chosen only when a report is made.
// Kept for this browser tab's session (sessionStorage, 2026-12-07: it survives
// a refresh), never in localStorage, the template or the server. It goes when
// the tab is closed, when the user signs out (logout), when the session expires
// (a 401 from the API) and when the user removes it (the ✕ in Preview PDF).
import { defineStore } from "pinia";
import { ref } from "vue";
import type { ReportProject } from "@/types/dataSource";
import type { ApiStatusDetail } from "@/types/api";

export const CHOSEN_PROJECT_STORAGE_KEY = "designer.chosenProject";

// The project kept for this tab, or null (anything unreadable is dropped)
function readStoredProject(): ReportProject | null {
  try {
    const raw = sessionStorage.getItem(CHOSEN_PROJECT_STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Partial<ReportProject>;
    return typeof stored.id === "string" && stored.id && typeof stored.name === "string"
      ? { id: stored.id, name: stored.name }
      : null;
  } catch {
    return null;
  }
}

export const useChosenProjectStore = defineStore("chosenProject", () => {
  const project = ref<ReportProject | null>(readStoredProject());

  function choose(next: ReportProject) {
    project.value = { id: next.id, name: next.name };
    try {
      sessionStorage.setItem(CHOSEN_PROJECT_STORAGE_KEY, JSON.stringify(project.value));
    } catch {
      // Storage full or blocked: it stays in memory for now
    }
  }

  // Let go of the project (Preview PDF then asks again)
  function clear() {
    project.value = null;
    sessionStorage.removeItem(CHOSEN_PROJECT_STORAGE_KEY);
  }

  // The session expired (the API client's 401): the choice was that session's
  window.addEventListener("api:status", (event) => {
    if ((event as CustomEvent<ApiStatusDetail>).detail?.status === 401) clear();
  });

  return { project, choose, clear };
});
