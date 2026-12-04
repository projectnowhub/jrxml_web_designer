// The title above a project-data table: a Sub-heading with the table's name
// ("Procurement Register"), added when the table first gets its data. Being a
// Sub-heading, the Table of Contents lists it (and its PDF bookmark / link)
// like any other; its eye there leaves it out of the contents only.
//
// The title belongs to its table (`com.cdp.table.title` = {"dataset","auto"}):
// - it stays just above the table, as wide as it (moved with it)
// - it follows the table's name while it still shows the name it was given
//   (`auto`); a title the user typed is kept
// - it goes when the table is deleted; "Show a title above the table" in the
//   table's Basic Settings removes / adds it
// Only on normal pages' Detail (where data tables live).

import type { Band, DesignElement, TableElement, TextFieldElement } from "@/types";
import type { FrameTemplateContext } from "@/utils/framePresets";
import { buildReportPart } from "@/utils/reportParts";
import { textOf } from "@/utils/contentsList";
import { oneLineTextHeight } from "@/utils/elementUtils";

export const TABLE_TITLE_PROPERTY = "com.cdp.table.title";

// Space between the title and its table
const TITLE_GAP = 4;

interface TitleLink {
  dataset: string;
  // The words it was given: while it still shows them it follows the table's name
  auto: string;
}

function readLink(element: DesignElement): TitleLink | null {
  const raw = (element.properties ?? []).find((p) => p.name === TABLE_TITLE_PROPERTY)?.value;
  if (!raw) return null;
  try {
    const link = JSON.parse(raw) as Partial<TitleLink>;
    return typeof link.dataset === "string" ? { dataset: link.dataset, auto: String(link.auto ?? "") } : null;
  } catch {
    return null;
  }
}

function writeLink(element: DesignElement, link: TitleLink): void {
  element.properties = [
    ...(element.properties ?? []).filter((p) => p.name !== TABLE_TITLE_PROPERTY),
    { name: TABLE_TITLE_PROPERTY, value: JSON.stringify(link) },
  ];
}

const literal = (text: string) => `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

export const isTableTitle = (element: DesignElement): boolean => element.type === "textField" && readLink(element) !== null;

// The name a table's title shows: its table's name in the CDP app
export function tableTitleText(table: TableElement): string {
  return (table.binding?.sourceName || table.binding?.tableName || "").trim();
}

// The title of `table` in `band`, if it has one
export function findTableTitle(band: Band, table: TableElement): number {
  const dataset = table.binding?.datasetName;
  if (!dataset) return -1;
  return band.elements.findIndex((e) => readLink(e)?.dataset === dataset);
}

const pageOf = (e: DesignElement) => e.pageIndex ?? 0;

// Put the title right above its table, as wide as it; a table at the top of
// its page moves down to make room (returns whether anything moved)
function placeTitle(title: DesignElement, table: TableElement, printableWidth: number): boolean {
  const before = `${title.x},${title.y},${title.width},${table.y},${title.pageIndex}`;
  const height = Math.max(title.height, oneLineTextHeight((title as TextFieldElement).fontSize ?? 9));
  title.height = height;
  if (table.y < height + TITLE_GAP) table.y = height + TITLE_GAP;
  title.x = Math.max(0, table.x);
  title.width = Math.max(40, Math.min(table.width, printableWidth - title.x));
  title.y = table.y - height - TITLE_GAP;
  if (table.pageIndex !== undefined) title.pageIndex = table.pageIndex;
  return before !== `${title.x},${title.y},${title.width},${table.y},${title.pageIndex}`;
}

// A new title above `table` (in the same undo step as the change that gave
// the table its data). Nothing when it has one or no name.
export function addTableTitle(band: Band, table: TableElement, ctx: FrameTemplateContext): boolean {
  const text = tableTitleText(table);
  if (!text || findTableTitle(band, table) !== -1 || !table.binding) return false;
  const title = { ...buildReportPart("partSubHeading", ctx), uuid: crypto.randomUUID() } as TextFieldElement;
  title.expression = literal(text);
  writeLink(title, { dataset: table.binding.datasetName, auto: text });
  placeTitle(title, table, ctx.availableWidth);
  const index = band.elements.indexOf(table);
  band.elements.splice(index === -1 ? band.elements.length : index, 0, title);
  return true;
}

// The title taken away; the table moves up into its place
export function removeTableTitle(band: Band, table: TableElement): boolean {
  const index = findTableTitle(band, table);
  if (index === -1) return false;
  const title = band.elements[index]!;
  band.elements.splice(index, 1);
  if (pageOf(title) === pageOf(table)) table.y = Math.max(0, title.y);
  return true;
}

// After every change (report store's updateJrxml, same undo step): titles
// whose table is gone are removed, the others kept above their table and
// following its name. Returns whether anything changed.
export function syncTableTitles(bands: Band[], printableWidth: number): boolean {
  const detail = bands.find((b) => b.type === "detail");
  if (!detail) return false;
  const tables = new Map<string, TableElement>();
  for (const e of detail.elements) {
    if (e.type === "table" && (e as TableElement).binding?.datasetName) {
      tables.set((e as TableElement).binding!.datasetName, e as TableElement);
    }
  }
  let changed = false;
  const kept: DesignElement[] = [];
  const seen = new Set<string>();
  for (const e of detail.elements) {
    const link = readLink(e);
    if (!link) {
      kept.push(e);
      continue;
    }
    const table = tables.get(link.dataset);
    // Its table deleted (or a second title for the same table): it goes
    if (!table || seen.has(link.dataset)) {
      changed = true;
      continue;
    }
    seen.add(link.dataset);
    const name = tableTitleText(table);
    if (name && textOf(e) === link.auto && link.auto !== name) {
      (e as TextFieldElement).expression = literal(name);
      writeLink(e, { ...link, auto: name });
      changed = true;
    }
    if (placeTitle(e, table, printableWidth)) changed = true;
    kept.push(e);
  }
  if (kept.length !== detail.elements.length) detail.elements = kept;
  return changed;
}

// Titles elsewhere (pasted into a header, a copy whose table got a new name)
// are ordinary Sub-headings: the link only means something next to its table
export function dropTableTitleLink(element: DesignElement): void {
  if (!readLink(element)) return;
  element.properties = (element.properties ?? []).filter((p) => p.name !== TABLE_TITLE_PROPERTY);
}
