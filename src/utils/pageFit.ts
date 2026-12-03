import type {
  Band,
  ContentsListElement,
  CustomTableElement,
  DesignElement,
  FrameElement,
  TableElement,
  TextFieldElement,
} from "@/types";
import { findPageBorder, fitChildrenToFrame } from "@/utils/framePresets";
import { isWatermark } from "@/utils/watermark/watermarkElement";
import { minContentsListWidth } from "@/utils/contentsList";
import { fitTableToBox } from "@/utils/customTable";
import { scaleColumnWidths } from "@/utils/table/dataTable";

// One printable area (a page's, or its section's width)
export interface PageArea {
  width: number;
  height: number;
}

// Kinds that keep their proportions when the page gets wider or narrower
const PROPORTIONAL_TYPES = new Set(["image", "chart", "barcode", "ellipse"]);

// After an element's size changed: what lives inside it follows (a typed
// table's columns, a data table's columns, a contents list's least width)
function fitInsides(el: DesignElement): void {
  if (el.type === "customTable") fitTableToBox(el as CustomTableElement);
  if (el.type === "table") {
    const binding = (el as TableElement).binding;
    if (binding?.columns?.length) binding.columns = scaleColumnWidths(binding.columns, el.width);
  }
  if (el.type === "contentsList") {
    el.width = Math.max(el.width, minContentsListWidth((el as ContentsListElement).list));
  }
}

const sideways = (el: DesignElement) => {
  const rotation = (el as TextFieldElement).rotation;
  return rotation === "Left" || rotation === "Right";
};

export interface PageFitResult {
  // The page border was resized to the new printable area
  borderResized: boolean;
  // Number of elements moved (or narrowed) to fit
  moved: number;
}

// Resize a box, keeping its items in step (same rules as resizing it by hand)
function resizeBox(box: FrameElement, width: number, height: number) {
  const fitted = fitChildrenToFrame(
    box.elements ?? [],
    { width: box.width, height: box.height },
    { width, height },
  );
  box.elements?.forEach((child, i) => Object.assign(child, fitted[i]));
  box.width = width;
  box.height = height;
}

// Move an element inside the printable width and its band; narrow it only when
// it is wider than the page (tables keep their columns and are only moved).
// `carriesOn`: a normal page's Detail, where what reaches past the bottom is
// carried on to a new page afterwards (utils/sectionFit.ts), so it isn't
// piled up at the bottom here
function fitElement(el: DesignElement, width: number, bandHeight: number, carriesOn = false): boolean {
  const before = [el.x, el.y, el.width];
  if (el.width > width && el.type !== "table") {
    if (el.type === "frame") resizeBox(el as FrameElement, width, el.height);
    else el.width = width;
    fitInsides(el);
  }
  if (el.x + el.width > width) el.x = Math.max(0, width - el.width);
  if (!carriesOn && el.height <= bandHeight && el.y + el.height > bandHeight) {
    el.y = bandHeight - el.height;
  }
  return before[0] !== el.x || before[1] !== el.y || before[2] !== el.width;
}

// One element made sx times as wide, keeping its place in the layout (its
// height may change: proportional kinds, texts). `textHeight` = the height a
// text needs at a width (the canvas's own measure)
function scaleElementWidth(
  el: DesignElement,
  sx: number,
  textHeight?: (el: TextFieldElement, width: number) => number | null,
): void {
  const oldWidth = el.width;
  const oldHeight = el.height;
  el.x = Math.max(0, Math.round(el.x * sx));
  if (PROPORTIONAL_TYPES.has(el.type)) {
    el.width = Math.max(1, Math.round(el.width * sx));
    el.height = Math.max(1, Math.round(el.height * sx));
  } else if (el.type === "line") {
    // A rule across the page follows it; an upright line only moves
    if (el.width >= el.height) el.width = Math.max(1, Math.round(el.width * sx));
  } else if (el.type === "textField" && sideways(el)) {
    // Sideways text: its width is its lines stacked across, kept
  } else if (el.type === "frame") {
    resizeBox(el as FrameElement, Math.max(1, Math.round(el.width * sx)), el.height);
  } else {
    el.width = Math.max(1, Math.round(el.width * sx));
  }
  fitInsides(el);
  // A text gets the height its words need at the new width; a text the user
  // gave room to keeps that room (it only grows)
  if (el.type === "textField" && !sideways(el) && textHeight && el.width !== oldWidth) {
    const neededBefore = textHeight(el as TextFieldElement, oldWidth);
    const neededNow = textHeight(el as TextFieldElement, el.width);
    if (neededBefore !== null && neededNow !== null) {
      el.height = Math.max(1, oldHeight <= neededBefore + 2 ? neededNow : Math.max(oldHeight, neededNow));
    }
  }
}

// A page's (or section's) elements made sx times as wide, top to bottom: an
// element keeps its gap to the element right above it (the closest one wholly
// above that it shares some width with), so it moves down (or up) with what
// that one grew (or shrank), and never ends up on top of anything else above
// it. Going back to the old width gives the old layout. Returns the number of
// elements changed
function scaleLayoutWidth(
  elements: DesignElement[],
  sx: number,
  textHeight?: (el: TextFieldElement, width: number) => number | null,
): number {
  const before = elements.map((el) => ({ x: el.x, y: el.y, width: el.width, height: el.height }));
  elements.forEach((el) => scaleElementWidth(el, sx, textHeight));
  const order = elements.map((_, i) => i).sort((a, b) => before[a]!.y - before[b]!.y);
  order.forEach((i, at) => {
    const me = before[i]!;
    const above = order
      .slice(0, at)
      .filter((j) => {
        const a = before[j]!;
        return a.y + a.height <= me.y + 0.5 && a.x < me.x + me.width && me.x < a.x + a.width;
      });
    if (!above.length) return;
    // The closest above: its gap is kept
    const closestBottom = Math.max(...above.map((j) => before[j]!.y + before[j]!.height));
    let y = -Infinity;
    for (const j of above) {
      const a = before[j]!;
      const newBottom = elements[j]!.y + elements[j]!.height;
      y = Math.max(y, a.y + a.height >= closestBottom - 0.5 ? newBottom + (me.y - (a.y + a.height)) : newBottom);
    }
    elements[i]!.y = Math.max(0, Math.round(y));
  });
  return elements.filter((el, i) => {
    const b = before[i]!;
    return el.x !== b.x || el.y !== b.y || el.width !== b.width || el.height !== b.height;
  }).length;
}

/**
 * After the paper size, orientation or margins change: the content follows
 * the page, the way a word processor's does. On normal pages and in the
 * headers / footers every position and width scales with the printable
 * width (full width stays full width, centred stays centred, columns stay
 * columns; pictures, charts, barcodes and circles keep their proportions;
 * texts take the height their words need), and what is below moves with
 * what grew or shrank above it. A cover or contents page is one composition:
 * it is scaled to its new area as a whole. The page border and the
 * watermark follow in fitContentToPage / syncWatermarks. Run before
 * fitContentToPage. Returns the number of elements changed.
 */
export function adaptContentToPage(
  bands: Band[],
  // The area before and after, for a section or a Detail page
  areas: (band: Band, pageIndex: number | undefined) => { from: PageArea; to: PageArea; special: boolean },
  textHeight?: (el: TextFieldElement, width: number) => number | null,
): number {
  const border = findPageBorder(bands);
  let changed = 0;
  bands.forEach((band, bandIndex) => {
    const groups = new Map<number | undefined, DesignElement[]>();
    band.elements?.forEach((el, elementIndex) => {
      if (isWatermark(el)) return;
      if (border?.bandIndex === bandIndex && border.elementIndex === elementIndex) return;
      const key = band.type === "detail" ? el.pageIndex : undefined;
      groups.set(key, [...(groups.get(key) ?? []), el]);
    });
    groups.forEach((elements, pageIndex) => {
      const { from, to, special } = areas(band, pageIndex);
      const sx = to.width / Math.max(1, from.width);
      const sy = to.height / Math.max(1, from.height);
      if (special) {
        if (Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001) return;
        scaleElementsToArea(elements, from, to);
        changed += elements.length;
        return;
      }
      if (Math.abs(sx - 1) < 0.001) return;
      changed += scaleLayoutWidth(elements, sx, textHeight);
    });
  });
  return changed;
}

/**
 * After the paper size or margins change: the page border is resized to the new
 * printable area (keeping its style), and elements that no longer fit are moved
 * inside it. Nothing is deleted. Band heights must already fit the new page.
 */
export function fitContentToPage(
  bands: Band[],
  area: { width: number; height: number },
  // Detail pages with their own area (a cover or contents page): its size
  pageArea: (pageIndex: number | undefined) => { width: number; height: number } | null = () => null,
): PageFitResult {
  const width = Math.max(1, Math.round(area.width));
  const height = Math.max(1, Math.round(area.height));
  const border = findPageBorder(bands);
  let borderResized = false;
  let moved = 0;

  bands.forEach((band, bandIndex) => {
    // The Background band covers the printable area of every page
    if (band.type === "background") {
      band.height = border ? height : Math.min(band.height, height);
    }
    band.elements?.forEach((el, elementIndex) => {
      // The watermark always covers the printable area (syncWatermarks sizes it)
      if (isWatermark(el)) return;
      if (border?.bandIndex === bandIndex && border.elementIndex === elementIndex) {
        if (el.x !== 0 || el.y !== 0 || el.width !== width || el.height !== height) {
          el.x = 0;
          el.y = 0;
          resizeBox(el as FrameElement, width, height);
          borderResized = true;
        }
        return;
      }
      const area = band.type === "detail" ? pageArea(el.pageIndex) : null;
      const carriesOn = band.type === "detail" && !area;
      if (fitElement(el, area ? area.width : width, area ? area.height : band.height, carriesOn)) moved++;
    });
  });

  return { borderResized, moved };
}

/**
 * A whole page's content fitted to a new area (a cover switched between the
 * whole sheet and the printable page): every position and size is scaled in
 * proportion, so the design keeps its layout. Text keeps its height (it
 * follows the font size); boxes scale their parts the same way.
 */
export function scaleElementsToArea(
  elements: DesignElement[],
  from: { width: number; height: number },
  to: { width: number; height: number },
): void {
  const sx = to.width / Math.max(1, from.width);
  const sy = to.height / Math.max(1, from.height);
  const scale = (list: DesignElement[], limit: { width: number; height: number }) => {
    for (const el of list) {
      const keepHeight = el.type === "textField";
      el.x = Math.max(0, Math.round(el.x * sx));
      el.y = Math.max(0, Math.round(el.y * sy));
      el.width = Math.max(1, Math.min(Math.round(el.width * sx), limit.width - el.x));
      if (!keepHeight) el.height = Math.max(1, Math.round(el.height * sy));
      el.height = Math.min(el.height, Math.max(1, limit.height - el.y));
      if (el.type === "frame" && el.elements?.length) {
        scale(el.elements, { width: el.width, height: el.height });
      }
      fitInsides(el);
    }
  };
  scale(elements, to);
}
