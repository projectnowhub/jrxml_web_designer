// The open template's working copy in this browser. The report server's edit
// request can take a while (or fail), so every change is also kept here: the
// template's model, its undo / redo steps, its JRXML and name. A refresh or a
// tab closed before the server had the changes brings them back, with their
// undo steps (PDFDesigner.vue openDefaultTemplate). Only the open template's:
// opening another template drops it, and so does signing out.
import { WORKING_COPY_MAX_STEPS, WORKING_COPY_STORAGE_KEY } from "@/constants/constants";
import type { TemplateWorkingCopy } from "@/types/template";

const isQuotaError = (error: unknown) =>
  error instanceof DOMException && (error.name === "QuotaExceededError" || error.code === 22);

export function readWorkingCopy(): TemplateWorkingCopy | null {
  try {
    const raw = localStorage.getItem(WORKING_COPY_STORAGE_KEY);
    if (!raw) return null;
    const copy = JSON.parse(raw) as Partial<TemplateWorkingCopy> | null;
    if (
      !copy ||
      typeof copy.templateId !== "string" ||
      typeof copy.jrxml !== "string" ||
      typeof copy.name !== "string" ||
      !copy.state?.model ||
      !Array.isArray(copy.state.undo) ||
      !Array.isArray(copy.state.redo)
    ) {
      return null;
    }
    return copy as TemplateWorkingCopy;
  } catch {
    return null;
  }
}

// Keeps it, with as many recent undo / redo steps as the browser's storage
// takes (all, then fewer, then none); false when even the template alone
// doesn't fit
export function writeWorkingCopy(copy: TemplateWorkingCopy): boolean {
  const undo = copy.state.undo.slice(-WORKING_COPY_MAX_STEPS);
  const redo = copy.state.redo.slice(-WORKING_COPY_MAX_STEPS);
  for (const keep of [WORKING_COPY_MAX_STEPS, 10, 3, 0]) {
    const trimmed: TemplateWorkingCopy = {
      ...copy,
      state: { model: copy.state.model, undo: keep ? undo.slice(-keep) : [], redo: keep ? redo.slice(-keep) : [] },
    };
    try {
      localStorage.setItem(WORKING_COPY_STORAGE_KEY, JSON.stringify(trimmed));
      return true;
    } catch (error) {
      if (!isQuotaError(error)) return false;
    }
  }
  clearWorkingCopy();
  return false;
}

// The server confirmed it has this JRXML and name: the copy is kept (its undo
// steps), marked as on the server
export function markWorkingCopySaved(templateId: string, jrxml: string, name: string): void {
  const copy = readWorkingCopy();
  if (!copy || copy.templateId !== templateId || copy.jrxml !== jrxml || copy.name !== name || copy.serverHas) return;
  try {
    localStorage.setItem(WORKING_COPY_STORAGE_KEY, JSON.stringify({ ...copy, serverHas: true }));
  } catch {
    // Storage blocked: it stays marked as not saved, which only means it is sent again
  }
}

export function clearWorkingCopy(): void {
  try {
    localStorage.removeItem(WORKING_COPY_STORAGE_KEY);
  } catch {
    // Storage blocked: nothing kept
  }
}
