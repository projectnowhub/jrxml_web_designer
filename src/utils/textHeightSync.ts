// Texts at least one line of their font tall. JasperReports leaves a text out
// of the PDF when its first line doesn't fit its box in the report server's
// font (Noto Sans SC needs about 1.45 × the size, PDF_TEXT_LINE_HEIGHT), so a
// text fitted with a smaller line spacing (16 px for 12 pt) printed nothing.
// Run by the report store's updateJrxml(), so it is part of the change being
// written (the same undo step); the section-fit layer runs after it.

import type { Band, DesignElement } from "@/types";
import { oneLineTextHeight } from "./elementUtils";

// What the PDF prints a text without its own size in (JasperReports' default)
const PDF_DEFAULT_FONT_SIZE = 10;

// A text's least height (sideways text runs along its height: not raised)
function neededHeight(element: DesignElement, defaultSize: number): number | null {
  if (element.type !== "textField") return null;
  const text = element as DesignElement & { fontSize?: number; rotation?: string; box?: unknown };
  if (text.rotation === "Left" || text.rotation === "Right") return null;
  return oneLineTextHeight(text.fontSize || defaultSize, text.box);
}

// One list of items (a section's or a box's, with its height): each text too
// short for one line is made that tall. One that would then reach past the
// bottom moves up instead (a section's text only when it was inside the
// section: a cover or contents page uses more than the Detail section's
// height), and one that can't fit inside a box is left alone
function raiseTexts(
  elements: DesignElement[],
  defaultSize: number,
  skip: (element: DesignElement) => boolean,
  areaHeight: number,
  inBox: boolean,
): boolean {
  let changed = false;
  for (const element of elements) {
    const children = (element as DesignElement & { elements?: DesignElement[] }).elements;
    if (element.type === "frame" && Array.isArray(children)) {
      if (raiseTexts(children, defaultSize, skip, element.height, true)) changed = true;
      continue;
    }
    if (skip(element)) continue;
    const needed = neededHeight(element, defaultSize);
    if (needed === null || element.height >= needed) continue;
    if (inBox && needed > areaHeight) continue;
    const wasInside = element.y + element.height <= areaHeight;
    if ((inBox || wasInside) && element.y + needed > areaHeight) element.y = Math.max(0, areaHeight - needed);
    element.height = needed;
    changed = true;
  }
  return changed;
}

// Every text on every page section (the Background's included) at least one
// line of its font tall; says whether anything changed
export function keepTextsOneLineTall(
  bands: Band[],
  defaultFontSize: number | undefined,
  skip: (element: DesignElement) => boolean = () => false,
): boolean {
  const defaultSize = Math.max(PDF_DEFAULT_FONT_SIZE, defaultFontSize || 0);
  let changed = false;
  for (const band of bands) {
    if (raiseTexts(band.elements, defaultSize, skip, band.height, false)) changed = true;
  }
  return changed;
}
