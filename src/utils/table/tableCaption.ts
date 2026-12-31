// A table's title ("Contract Register"), printed just above the table.
//
// - Kept with the table (`caption` on a data table or a typed table, written as
//   the CAPTION_PROPERTY JRXML property on the table), drawn above the table's
//   box on the canvas, so it always moves, copies and deletes with the table.
// - In the JRXML it is a text field written right before the table, marked with
//   CAPTION_PART_PROPERTY (the parser skips it and rebuilds the title from the
//   table's property) and carrying a PDF bookmark, so a Table of Contents row
//   can jump to it.
// - The table keeps the title's room above it inside its section
//   (`keepCaptionsInSections`, in the report store's updateJrxml).
// Plain functions: nothing here uses the browser.

import type { Band, CustomTableElement, DesignElement, TableCaption, TableElement } from "@/types";
import { pageKind } from "../specialPages";

// The report settings that say which pages are normal ones
type PageProps = Parameters<typeof pageKind>[0];

// On the table: its title's setup (JSON)
export const CAPTION_PROPERTY = "com.cdp.table.caption";
// On the title's text field in the JRXML: the table's uuid
export const CAPTION_PART_PROPERTY = "com.cdp.table.captionPart";

// Room between the title and the table
export const CAPTION_GAP = 4;
export const CAPTION_TEXT_MAX = 200;

const COLOR = /^#[0-9a-fA-F]{6}$/;
const ALIGNS = ["Left", "Center", "Right"] as const;

export type CaptionedTable = TableElement | CustomTableElement;

export const isCaptionable = (el: DesignElement | null | undefined): el is CaptionedTable =>
  !!el && (el.type === "table" || el.type === "customTable");

export const captionOf = (el: DesignElement | null | undefined): TableCaption | undefined =>
  isCaptionable(el) ? el.caption : undefined;

export function defaultCaption(text: string): TableCaption {
  return { text: text.slice(0, CAPTION_TEXT_MAX), fontSize: 10, bold: true, color: "#1F2937", align: "Left" };
}

// The look a title gets back with Reset style (its words kept)
export function resetCaptionStyle(caption: TableCaption): void {
  const d = defaultCaption("");
  caption.fontSize = d.fontSize;
  caption.bold = d.bold;
  caption.color = d.color;
  caption.align = d.align;
}

// The words a new title starts with: what the table shows (its Project Fields
// table name, or its name)
export function suggestedCaptionText(el: CaptionedTable): string {
  if (el.type === "table") return (el.binding?.sourceName || el.binding?.tableName || "").trim();
  return "";
}

// The title's text line: one line of its font, as the PDF needs it
export const captionLineHeight = (caption: TableCaption) => Math.ceil(caption.fontSize * 1.45) + 1;
// Room the title takes above the table (none without a title)
export const captionSpace = (el: DesignElement | null | undefined): number => {
  const caption = captionOf(el);
  return caption ? captionLineHeight(caption) + CAPTION_GAP : 0;
};

// What the title shows: its words
export const captionLabel = (caption: TableCaption): string => caption.text.trim();

// The tables with a title on the normal pages, in page order (top to bottom,
// then left to right)
export function captionedTables(
  bands: Band[],
  props: PageProps,
): CaptionedTable[] {
  const detail = bands.find((b) => b.type === "detail");
  return (detail?.elements ?? [])
    .filter((el): el is CaptionedTable => isCaptionable(el) && !!el.caption && pageKind(props, el.pageIndex) === "normal")
    .sort((a, b) => (a.pageIndex ?? 0) - (b.pageIndex ?? 0) || a.y - b.y || a.x - b.x);
}

// Every table on the normal pages, titled or not, in page order (the Table of
// Contents' Tables card lists them all: ticking one without a title gives it one)
export function tablesOnPages(
  bands: Band[],
  props: PageProps,
): CaptionedTable[] {
  const detail = bands.find((b) => b.type === "detail");
  return (detail?.elements ?? [])
    .filter((el): el is CaptionedTable => isCaptionable(el) && pageKind(props, el.pageIndex) === "normal")
    .sort((a, b) => (a.pageIndex ?? 0) - (b.pageIndex ?? 0) || a.y - b.y || a.x - b.x);
}

// A table's title as shown ("" without one)
export const tableCaptionLabel = (el: CaptionedTable): string => (el.caption ? captionLabel(el.caption) : "");

// The title's text field id in the JRXML: worked out from the table's id (every
// hex digit of its last part turned over, so it never equals it), so an
// unchanged report always writes the same JRXML and a contents row finds it
export function captionUuid(tableUuid: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(tableUuid)) return tableUuid;
  const flip = tableUuid
    .slice(24)
    .split("")
    .map((c) => (15 - parseInt(c, 16)).toString(16))
    .join("");
  return tableUuid.slice(0, 24) + flip;
}

// ---------------------------------------------------------------------------
// Reading and writing the setup

export function normalizeCaption(raw: unknown): TableCaption | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<Record<keyof TableCaption, unknown>>;
  const d = defaultCaption("");
  const size = typeof r.fontSize === "number" && Number.isFinite(r.fontSize) ? Math.min(36, Math.max(6, Math.round(r.fontSize))) : d.fontSize;
  return {
    text: typeof r.text === "string" ? r.text.slice(0, CAPTION_TEXT_MAX) : "",
    fontSize: size,
    bold: r.bold !== false,
    color: typeof r.color === "string" && COLOR.test(r.color) ? r.color : d.color,
    align: ALIGNS.includes(r.align as (typeof ALIGNS)[number]) ? (r.align as TableCaption["align"]) : d.align,
  };
}

export function parseCaption(value: string | null | undefined): TableCaption | undefined {
  if (!value) return undefined;
  try {
    return normalizeCaption(JSON.parse(value));
  } catch {
    return undefined;
  }
}

export const serializeCaption = (caption: TableCaption) => JSON.stringify(normalizeCaption(caption) ?? caption);

// ---------------------------------------------------------------------------
// Kept inside the section: a table with a title is never higher than the
// title's room (from the section's top). True when a table moved

export function keepCaptionsInSections(bands: Band[]): boolean {
  let changed = false;
  for (const band of bands) {
    if (band.type === "background") continue;
    for (const el of band.elements) {
      const space = captionSpace(el);
      if (space && el.y < space) {
        el.y = space;
        changed = true;
      }
    }
  }
  return changed;
}
