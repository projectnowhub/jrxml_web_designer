// The project picked in this session for Preview PDF (the project the report
// is made for) and for the picture chooser's project photos. A template has
// no project: every project has the same fields, so the designer shows sample
// values and the project is chosen only when a report is made. Kept in memory
// only (never in browser storage); it stays while the app is open, so the
// next preview starts with it.
import { defineStore } from "pinia";
import { ref } from "vue";
import type { ReportProject } from "@/types/dataSource";

export const useChosenProjectStore = defineStore("chosenProject", () => {
  const project = ref<ReportProject | null>(null);

  function choose(next: ReportProject) {
    project.value = { id: next.id, name: next.name };
  }

  return { project, choose };
});
