// Template types: the report server's templates as the Templates page's cards
// and list show them (templates are kept only on the server).

import type { ReportSnapshot } from "@/stores/report";

export type TemplateSort = "lastModified" | "createdAt" | "name";
export type TemplateSortDirection = "asc" | "desc";

export interface TemplateSummary {
  id: string;
  name: string;
  createdAt: string;
  lastModified: string;
}

// A template as the cards and the list show it: its owner when it names one
// (its creator on the report server), else the list's own
export interface TemplateCard extends TemplateSummary {
  owner?: string;
}


// The open template's working copy in this browser (utils/workingCopy.ts):
// its model, undo / redo steps, JRXML and name, so a refresh or a closed tab
// loses nothing while the server's edit request is slow or failed. Only one,
// the open template's.
export interface TemplateWorkingState {
  model: ReportSnapshot;
  undo: ReportSnapshot[];
  redo: ReportSnapshot[];
}

export interface TemplateWorkingCopy {
  templateId: string;
  name: string;
  jrxml: string;
  // The server confirmed it has this JRXML and name (a save went through)
  serverHas: boolean;
  updatedAt: number;
  state: TemplateWorkingState;
}
