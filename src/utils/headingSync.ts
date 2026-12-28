// Headings that keep themselves in order, and contents lists that follow them.
//
// - Section Headings number themselves 1, 2… in page order, in the report's
//   style (`ReportProperties.headingNumbers`, written as HEADING_NUMBERS_PROPERTY).
//   A heading's number part is automatic while it carries HEADING_NUMBER_PROPERTY,
//   whose value is the text it was last given: when the text no longer matches,
//   the user typed their own number and that heading keeps it.
// - A contents list with `follow` gets its rows from the headings: the section
//   numbers they show, sub-sections counted with the list's own style, spread
//   over the list's chain (a second column, later contents pages).
//
// Both run after every change, before the JRXML is written (`syncHeadings`
// in the report store), so canvas, undo, saving and the JRXML always agree.
// Plain functions: nothing here uses the browser.

import type {
  Band,
  ContentsEntry,
  ContentsListData,
  ContentsListElement,
  DesignElement,
  FrameElement,
  HeadingNumbering,
  ReportProperties,
} from "@/types";
import {
  arrangeMovedRows,
  contentsItems,
  fitNumber,
  headingItems,
  hasProperty,
  rowsThatFit,
  isSourceRowKey,
  SOURCE_ROW_PREFIX,
  sourceRowKey,
  SECTION_HEADING_PROPERTY,
  type HeadingItem,
  AFFIX_MAX,
  isSectionStyle,
  sectionHeadingParts,
  sectionNumber,
  SUB_HEADING_PROPERTY,
  subNumber,
  syncContentsListSize,
  textOf,
} from "./contentsList";
import { pageKind, shiftPages, specialPageArea, specialPages } from "./specialPages";
import { refreshUuids } from "./elementUtils";
import { defaultCaption, tablesOnPages } from "./table/tableCaption";

// On a Section Heading's number part: the number it was given automatically
export const HEADING_NUMBER_PROPERTY = "com.cdp.heading.number";
// Report property: {"style":"1."} (left out for the default)
export const HEADING_NUMBERS_PROPERTY = "com.cdp.headingNumbers";

// What a report without the property uses ("SECTION 1."): every template made
// before new ones started with "1.", so they print as they always did
export const DEFAULT_HEADING_NUMBERING: HeadingNumbering = { style: "word", word: "SECTION" };
// What a new template starts with: just the number ("1.", "2."…)
export const NEW_REPORT_HEADING_NUMBERING: HeadingNumbering = { style: "1." };

type SyncProps = Pick<
  ReportProperties,
  | "coverPage"
  | "contentsPages"
  | "countSpecialPages"
  | "fullPageCover"
  | "headingNumbers"
  | "pageWidth"
  | "pageHeight"
  | "leftMargin"
  | "rightMargin"
  | "topMargin"
  | "bottomMargin"
>;

export const headingNumbering = (p: Pick<ReportProperties, "headingNumbers"> | undefined): HeadingNumbering =>
  p?.headingNumbers ?? DEFAULT_HEADING_NUMBERING;

export const headingNumberText = (numbering: HeadingNumbering, n: number) =>
  sectionNumber({ sectionStyle: numbering.style, sectionWord: numbering.word, sectionBefore: numbering.before, sectionAfter: numbering.after }, n);

const detailOf = (bands: Band[]) => bands.find((b) => b.type === "detail");

// The Section Heading boxes on the normal pages, in page order
export function sectionHeadings(bands: Band[], props: SyncProps): FrameElement[] {
  return (detailOf(bands)?.elements ?? [])
    .filter(
      (el): el is FrameElement =>
        el.type === "frame" && hasProperty(el, SECTION_HEADING_PROPERTY) && pageKind(props, el.pageIndex) === "normal",
    )
    .sort((a, b) => (a.pageIndex ?? 0) - (b.pageIndex ?? 0) || a.y - b.y || a.x - b.x);
}

// A heading's number part, when it is a text
export function headingNumberPart(heading: FrameElement): DesignElement | null {
  const { numberPart } = sectionHeadingParts(heading);
  return numberPart?.type === "textField" ? numberPart : null;
}

export const isAutoNumbered = (part: DesignElement | null | undefined) =>
  !!part && hasProperty(part, HEADING_NUMBER_PROPERTY);

// Turn a heading's automatic number on (the next sync writes the right one)
// or off (the number stays as it is, to be typed)
export function setAutoNumbered(part: DesignElement, on: boolean): void {
  const others = (part.properties ?? []).filter((p) => p?.name !== HEADING_NUMBER_PROPERTY);
  part.properties = on ? [...others, { name: HEADING_NUMBER_PROPERTY, value: textOf(part) }] : others;
}

function writeNumber(part: DesignElement, text: string): void {
  if (part.type !== "textField") return;
  part.markup = "none";
  part.expression = `"${text}"`;
  part.properties = [
    ...(part.properties ?? []).filter((p) => p?.name !== HEADING_NUMBER_PROPERTY),
    { name: HEADING_NUMBER_PROPERTY, value: textOf(part) },
  ];
}

// One row of an Automatic Table of Contents before it is numbered: a heading
// or a table on the pages (`item`), or a table of Project Fields that isn't in
// the template (its name only, after the others until the user moves it)
export interface AutomaticRow {
  key: string;
  entry: ContentsEntry;
  item?: HeadingItem;
}

// The rows of an Automatic Table of Contents, in the order it shows them
// (`after`: where the user moved table rows; the list's own by default)
export function automaticRows(
  bands: Band[],
  props: SyncProps,
  list: Pick<ContentsListData, "tables" | "sourceTables" | "adjust">,
  after = list.adjust?.after,
): AutomaticRow[] {
  const tables = new Set(list.tables ?? []);
  const items = (tables.size ? contentsItems(bands, props) : headingItems(bands, props)).filter(
    (h) => h.entry.kind !== "table" || (!!h.element.uuid && tables.has(h.element.uuid)),
  );
  const rows: AutomaticRow[] = items.map((h) => ({ key: h.element.uuid ?? "", entry: h.entry, item: h }));
  for (const source of list.sourceTables ?? []) {
    const key = sourceRowKey(source.id);
    rows.push({ key, entry: { number: "", title: source.title, page: "", level: 0, kind: "table", key } });
  }
  return arrangeMovedRows(rows, (r) => r.key || undefined, after);
}

// The template's sections in order (the user's rule, 2026-12-28): its Headings
// and the tables its Table of Contents lists as sections, so the Headings on
// the pages and the contents count the same 1, 2, 3. Automatic: in the order
// the contents shows them (moved rows and tables not in the template
// included); Manual: the tables linked to a row, in page order
function sectionOrder(bands: Band[], props: SyncProps): string[] {
  const elements = detailOf(bands)?.elements ?? [];
  const toc = findTableOfContents(elements);
  if (toc?.list.follow) {
    const levels = toc.list.adjust?.levels ?? {};
    return automaticRows(bands, props, toc.list)
      .filter((r) => (r.entry.kind === "table" ? (levels[r.key] ?? 0) === 0 : r.entry.level === 0))
      .map((r) => r.key);
  }
  const tables = new Map<string, 0 | 1>();
  for (const part of toc ? (elements.includes(toc) ? listChain(elements, toc) : [toc]) : []) {
    for (const e of part.list.entries) if (e.kind === "table" && e.key && !tables.has(e.key)) tables.set(e.key, e.level);
  }
  return (tables.size ? contentsItems(bands, props) : headingItems(bands, props))
    .filter((h) => (h.entry.kind === "table" ? tables.get(h.element.uuid ?? "") === 0 : h.entry.level === 0))
    .map((h) => h.element.uuid ?? "");
}

// Every automatic heading number counted again; true when one changed
export function renumberHeadings(bands: Band[], props: SyncProps): boolean {
  const numbering = headingNumbering(props);
  const order = sectionOrder(bands, props);
  let changed = false;
  sectionHeadings(bands, props).forEach((heading, i) => {
    const part = headingNumberPart(heading);
    if (!part || !isAutoNumbered(part)) return;
    const given = part.properties?.find((p) => p?.name === HEADING_NUMBER_PROPERTY)?.value ?? "";
    // Typed over by the user: that heading keeps its own number from now on
    if (textOf(part) !== given) {
      setAutoNumbered(part, false);
      changed = true;
      return;
    }
    const at = heading.uuid ? order.indexOf(heading.uuid) : -1;
    const wanted = headingNumberText(numbering, at === -1 ? i + 1 : at + 1);
    if (wanted !== given) {
      writeNumber(part, wanted);
      changed = true;
    }
    if (fitNumberPart(heading, part, wanted)) changed = true;
  });
  return changed;
}

// A number longer than its part ("SECTION 12." in a part made for "1.")
// widens it and moves the title along; never narrows what the user sized
function fitNumberPart(heading: FrameElement, part: DesignElement, text: string): boolean {
  const fontSize = part.type === "textField" ? (part.fontSize ?? 11) : 11;
  const needed = Math.ceil(text.length * fontSize * 0.62) + 10;
  const grow = needed - part.width;
  if (grow <= 0) return false;
  const { titleParts } = sectionHeadingParts(heading);
  // The title keeps at least 20px; without a title, the box's own edge
  const room = Math.min(
    grow,
    ...titleParts.map((title) => title.width - 20),
    titleParts.length ? Infinity : heading.width - part.x - part.width,
  );
  if (room <= 0) return false;
  part.width += room;
  for (const title of titleParts) {
    title.x += room;
    title.width -= room;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Contents lists that follow the headings

// Height of the area a Detail page offers (a cover / contents page: the page)
export function pageAreaHeight(bands: Band[], props: SyncProps, pageIndex: number | undefined): number {
  return specialPageArea(props as ReportProperties, pageIndex)?.height ?? detailOf(bands)?.height ?? 0;
}

// A list and the lists carrying it on, in order
export function listChain(elements: DesignElement[], list: ContentsListElement): ContentsListElement[] {
  const lists = elements.filter((e): e is ContentsListElement => e.type === "contentsList");
  const first = (list.list.continues && lists.find((l) => l.uuid === list.list.continues)) || list;
  return [
    first,
    ...lists
      .filter((l) => l !== first && l.list.continues && l.list.continues === first.uuid)
      .sort((a, b) => (a.pageIndex ?? 0) - (b.pageIndex ?? 0) || a.x - b.x),
  ];
}

// ---------------------------------------------------------------------------
// One Table of Contents per template (the user's rule, 2026-12-22): a list on a
// page with the lists carrying it on (a second column, later contents pages),
// or one list in a box on a normal page

const boxedLists = (elements: DesignElement[]): ContentsListElement[] =>
  elements.flatMap((e) =>
    e.type === "frame" ? (e.elements ?? []).filter((c): c is ContentsListElement => c.type === "contentsList") : [],
  );

// The template's Table of Contents: its first part (null: none)
export function findTableOfContents(elements: DesignElement[]): ContentsListElement | null {
  const lists = elements.filter((e): e is ContentsListElement => e.type === "contentsList");
  const ids = new Set(lists.map((l) => l.uuid));
  const firsts = lists
    .filter((l) => !l.list.continues || !ids.has(l.list.continues))
    .sort((a, b) => (a.pageIndex ?? 0) - (b.pageIndex ?? 0) || a.y - b.y || a.x - b.x);
  return firsts[0] ?? boxedLists(elements)[0] ?? null;
}

// The Table of Contents already in the template when `element` (a Table of
// Contents, or a box holding one) would be a second one; its own parts don't
// count. `element` may already be among `elements` (moved) or not (new, pasted)
export function otherTableOfContents(elements: DesignElement[], element: DesignElement): ContentsListElement | null {
  const mine =
    element.type === "contentsList"
      ? [element]
      : element.type === "frame"
        ? (element.elements ?? []).filter((c): c is ContentsListElement => c.type === "contentsList")
        : [];
  if (!mine.length) return null;
  const own = new Set<ContentsListElement>();
  for (const l of mine) {
    own.add(l);
    if (elements.includes(l)) for (const part of listChain(elements, l)) own.add(part);
  }
  const ownIds = new Set([...own].map((l) => l.uuid).filter(Boolean));
  const others = [...elements.filter((e): e is ContentsListElement => e.type === "contentsList"), ...boxedLists(elements)];
  return others.find((l) => !own.has(l) && !(l.uuid && ownIds.has(l.uuid))) ?? null;
}

// Takes the template's Table of Contents off the pages (every part; from its
// box when it is in one). Returns its first part's setup, every part's rows
// joined (null: there was none)
export function takeTableOfContents(elements: DesignElement[]): ContentsListElement["list"] | null {
  const first = findTableOfContents(elements);
  if (!first) return null;
  const top = elements.includes(first);
  const parts = top ? listChain(elements, first) : [first];
  const list: ContentsListElement["list"] = { ...JSON.parse(JSON.stringify(first.list)), entries: parts.flatMap((p) => p.list.entries.map((e) => ({ ...e }))) };
  delete list.continues;
  delete list.autoPage;
  if (top) {
    for (const part of parts) elements.splice(elements.indexOf(part), 1);
  } else {
    for (const box of elements) {
      if (box.type !== "frame" || !box.elements?.includes(first)) continue;
      box.elements.splice(box.elements.indexOf(first), 1);
    }
  }
  return list;
}

// Rows a part holds: room left on the page (leaving a 20px bottom buffer), or within its fixed box if specified
const capacity = (bands: Band[], props: SyncProps, l: ContentsListElement) => {
  const room = Math.max(l.list.rowHeight, pageAreaHeight(bands, props, l.pageIndex) - l.y - 20);
  const maxRows = rowsThatFit(l.list, room);
  if (l.list.fixedBox && l.height > 0) {
    return Math.min(rowsThatFit(l.list, l.height), maxRows);
  }
  return maxRows;
};

// Ensure contents lists fit their content cleanly. If a list was given a bloated
// fixedBox down to the bottom of the page, unfix it so it sizes to its rows.
function fixBoxes(bands: Band[], props: SyncProps, elements: DesignElement[]): boolean {
  let changed = false;
  for (const l of elements) {
    if (l.type !== "contentsList") continue;
    if (l.list.fixedBox) {
      const pageH = pageAreaHeight(bands, props, l.pageIndex);
      const rowsH = Math.max(1, l.list.entries.length) * l.list.rowHeight;
      if (l.height >= pageH - l.y - 10 || l.height > rowsH + l.list.rowHeight * 2) {
        delete l.list.fixedBox;
        l.height = rowsH;
        changed = true;
      }
    }
  }
  return changed;
}

// The parts on later contents pages take the first part's place and width, so
// arranging the first page arranges them all (each part's height fits its own rows)
function sharePlace(first: ContentsListElement, part: ContentsListElement): boolean {
  if ((part.pageIndex ?? 0) === (first.pageIndex ?? 0)) return false;
  let changed = false;
  for (const key of ["x", "y", "width"] as const) {
    if (part[key] !== first[key]) {
      part[key] = first[key];
      changed = true;
    }
  }
  return changed;
}

// The rows the headings give a list (automatic mode): section numbers as the
// headings show them, sub-sections counted under each section in the list's
// own style, or the numbers typed per row when the list has `ownNumbers`.
// Headings the user left out are skipped. The tables ticked in the Tables
// card (`tables`) come in at their title's place (or where the user moved
// them, `adjust.after`), as section rows (sub-section ones: `adjust.levels`),
// counted like the headings (`sectionOrder`: the Headings count them too)
function followedEntries(bands: Band[], props: SyncProps, first: ContentsListElement): ContentsEntry[] {
  const { hidden = [], numbers = {}, levels = {} } = first.list.adjust ?? {};
  const numbering = headingNumbering(props);
  let section = 0;
  let sub = 0;
  const out: ContentsEntry[] = [];
  for (const h of automaticRows(bands, props, first.list)) {
    const key = h.key;
    if (h.entry.kind === "table") {
      const level = levels[key] ?? 0;
      if (level === 0) {
        section += 1;
        sub = 0;
      } else {
        sub += 1;
      }
      if (first.list.sectionsOnly && level === 1) continue;
      const number = first.list.ownNumbers
        ? (numbers[key] ?? "")
        : level === 0
          ? headingNumberText(numbering, section)
          : subNumber(first.list, section, sub);
      out.push({ ...h.entry, level, number });
      continue;
    }
    const left = !!key && hidden.includes(key);
    // A section left out keeps its number on its page; sub-sections have none
    if (h.entry.level === 0) {
      section += 1;
      sub = 0;
    } else if (!left) {
      sub += 1;
    }
    if (left || (first.list.sectionsOnly && h.entry.level === 1)) continue;
    const number = first.list.ownNumbers
      ? (numbers[key] ?? "")
      : h.entry.level === 0
        ? h.entry.number
        : subNumber(first.list, section, sub);
    out.push({ ...h.entry, number, ...(key ? { key } : {}) });
  }
  return out;
}

// Lists carrying on a list that is gone (deleted): the first of them in page
// order becomes the first list, the others carry it on; true when one changed
export function repairListChains(elements: DesignElement[]): boolean {
  const lists = elements.filter((e): e is ContentsListElement => e.type === "contentsList");
  const ids = new Set(lists.map((l) => l.uuid).filter(Boolean));
  const orphans = new Map<string, ContentsListElement[]>();
  for (const l of lists) {
    const target = l.list.continues;
    if (target && !ids.has(target)) orphans.set(target, [...(orphans.get(target) ?? []), l]);
  }
  for (const group of orphans.values()) {
    group.sort((a, b) => (a.pageIndex ?? 0) - (b.pageIndex ?? 0) || a.x - b.x);
    const [first, ...rest] = group;
    delete first!.list.continues;
    for (const l of rest) l.list.continues = first!.uuid;
  }
  return orphans.size > 0;
}

// What every part of a Table of Contents shares with its first part: its look
// and its numbering (one Table of Contents, however many pages it takes)
const SHARED_KEYS = [
  "rowHeight",
  "fontSize",
  "numberWidth",
  "pageWidth",
  "leader",
  "boldSections",
  "color",
  "numberFill",
  "numberColor",
  "autoNumber",
  "sectionStyle",
  "sectionWord",
  "sectionBefore",
  "sectionAfter",
  "subStyle",
  "follow",
  "ownNumbers",
  "sectionsOnly",
] as const;

function shareLook(first: ContentsListElement, part: ContentsListElement): boolean {
  let changed = false;
  for (const key of SHARED_KEYS) {
    const value = first.list[key];
    if (part.list[key] === value) continue;
    if (value === undefined) delete part.list[key];
    else (part.list as unknown as Record<string, unknown>)[key] = value;
    changed = true;
  }
  return changed;
}

// A Table of Contents on contents pages is one list: its parts on later
// contents pages (or a second column) share the first part's look, and all its
// rows (from the headings when it follows them, else the typed ones) are spread
// over the parts by the room on each page, the last part taking the rest.
// Elsewhere only a list that follows the headings is rebuilt (typed lists on
// normal pages are left as they are). True when one changed
export const onContentsPages = (props: SyncProps, list: ContentsListElement) =>
  pageKind(props, list.pageIndex) === "contents";

export function syncFollowingLists(bands: Band[], props: SyncProps): boolean {
  const detail = detailOf(bands);
  if (!detail) return false;
  let changed = repairListChains(detail.elements);
  if (fixBoxes(bands, props, detail.elements)) changed = true;
  const firsts = detail.elements.filter(
    (e): e is ContentsListElement => e.type === "contentsList" && !e.list.continues,
  );
  for (const first of firsts) {
    const shared = onContentsPages(props, first);
    if (!shared && !first.list.follow) continue;
    const chain = listChain(detail.elements, first);
    if (shared) {
      for (const part of chain.slice(1)) {
        if (shareLook(first, part)) changed = true;
        if (sharePlace(first, part)) changed = true;
      }
    }
    const followed = first.list.follow ? followedEntries(bands, props, first) : [];
    // Headings on the pages but every one left out (or not shown): no rows,
    // never the rows the list had before
    const noHeadings = !headingItems(bands, props).length;
    const rest =
      first.list.follow && (followed.length > 0 || !noHeadings)
        ? followed
        : chain.flatMap((l) => l.list.entries.map((e) => ({ ...e })));
    // No headings yet: the design's sample rows stay, numbered in the current
    // style (sections like the headings would be, sub-sections in the list's)
    if (first.list.follow && !followed.length && noHeadings && !first.list.ownNumbers) {
      const numbering = headingNumbering(props);
      let section = 0;
      let sub = 0;
      for (const e of rest) {
        if (e.level === 0) {
          section += 1;
          sub = 0;
          e.number = headingNumberText(numbering, section);
        } else {
          sub += 1;
          e.number = subNumber(first.list, section, sub);
        }
      }
    }
    chain.forEach((l, i) => {
      const take = i === chain.length - 1 ? rest.length : Math.min(capacity(bands, props, l), rest.length);
      const entries = rest
        .splice(0, take)
        .map((e) =>
          first.list.follow && !first.list.ownNumbers && e.level === 0 && e.number ? { ...e, number: fitNumber(l.list, e.number) } : e,
        );
      if (JSON.stringify(entries) !== JSON.stringify(l.list.entries)) {
        l.list.entries = entries;
        changed = true;
      }
      const height = l.height;
      syncContentsListSize(l);
      if (l.height !== height) changed = true;
    });
  }
  return changed;
}

// A Table of Contents inside a box (normal pages only): its rows follow the
// headings like any list on a normal page, and the box grows to hold it
function syncBoxedLists(bands: Band[], props: SyncProps, elements: DesignElement[]): boolean {
  let changed = false;
  for (const box of elements) {
    if (box.type !== "frame") continue;
    for (const l of box.elements ?? []) {
      if (l.type !== "contentsList") continue;
      if (l.list.continues) {
        delete l.list.continues;
        changed = true;
      }
      if (l.list.follow) {
        const entries = followedEntries(bands, props, l).map((e) =>
          !l.list.ownNumbers && e.level === 0 && e.number ? { ...e, number: fitNumber(l.list, e.number) } : e,
        );
        const keepSamples = !entries.length && !headingItems(bands, props).length;
        if (!keepSamples && JSON.stringify(entries) !== JSON.stringify(l.list.entries)) {
          l.list.entries = entries;
          changed = true;
        }
      }
      const height = l.height;
      syncContentsListSize(l);
      if (l.height !== height) changed = true;
      if (l.y + l.height > box.height) {
        box.height = l.y + l.height;
        changed = true;
      }
    }
  }
  return changed;
}

// Rows of a Table of Contents that don't fit on its last page
export function followOverflow(bands: Band[], props: SyncProps, list: ContentsListElement): number {
  const detail = detailOf(bands);
  if (!detail) return 0;
  const chain = listChain(detail.elements, list);
  if (!chain[0]!.list.follow && !onContentsPages(props, chain[0]!)) return 0;
  const last = chain[chain.length - 1]!;
  return Math.max(0, last.list.entries.length - capacity(bands, props, last));
}

// ---------------------------------------------------------------------------
// Decorations that follow a Table of Contents (a panel behind the rows, a line
// between two columns, a rule under the list): they carry FIT_LIST_PROPERTY,
// "bottom:N" = they end N px below the lists on their page, "after:N" = they
// start N px below them. Kept within the page. True when one changed

export const FIT_LIST_PROPERTY = "com.cdp.contents.fit";

export function fitListDecorations(bands: Band[], props: SyncProps): boolean {
  const detail = detailOf(bands);
  if (!detail) return false;
  let changed = false;
  for (const el of detail.elements) {
    const rule = (el.properties ?? []).find((p) => p?.name === FIT_LIST_PROPERTY)?.value;
    const match = rule?.match(/^(bottom|after):(-?\d+)$/);
    if (!match) continue;
    const page = el.pageIndex ?? 0;
    const lists = detail.elements.filter((e) => e.type === "contentsList" && (e.pageIndex ?? 0) === page);
    if (!lists.length) continue;
    const listBottom = Math.max(...lists.map((l) => l.y + l.height));
    const room = pageAreaHeight(bands, props, page);
    const gap = Number(match[2]);
    if (match[1] === "bottom") {
      const height = Math.max(1, Math.min(listBottom + gap, room) - el.y);
      if (height !== el.height) {
        el.height = height;
        changed = true;
      }
    } else {
      const y = Math.max(0, Math.min(listBottom + gap, room - el.height));
      if (y !== el.y) {
        el.y = y;
        changed = true;
      }
    }
  }
  return changed;
}

// Table rows that follow their table's coming and going (the user's wish,
// 2026-12-28), so a row never needs unticking and ticking again:
// - A listed table deleted from the pages: its row stays, by name only (no
//   page, no link), remembering its Project Fields table (`ContentsEntry.source`).
// - A table listed by name only, then put on the pages: the first data table of
//   that source in page order takes the row. A table without a title gets the
//   row's name as its title.
// Automatic moves the key between `tables` and `sourceTables` with its level,
// typed number and moved place; Manual keeps the row's words. True when one changed
function renameRowKey(list: ContentsListData, from: string, to: string | null): void {
  const a = list.adjust;
  if (!a) return;
  if (a.after) {
    const after: Record<string, string> = {};
    for (const [k, v] of Object.entries(a.after)) {
      if (k === from) {
        if (to) after[to] = v === from ? to : v;
        continue;
      }
      after[k] = v === from ? (to ?? a.after[from] ?? "") : v;
    }
    a.after = after;
  }
  for (const map of [a.levels, a.numbers] as Record<string, unknown>[]) {
    if (!map || !(from in map)) continue;
    if (to) map[to] = map[from];
    delete map[from];
  }
}

export function syncTableRows(bands: Band[], props: SyncProps): boolean {
  const elements = detailOf(bands)?.elements ?? [];
  const toc = findTableOfContents(elements);
  if (!toc) return false;
  const parts = elements.includes(toc) ? listChain(elements, toc) : [toc];
  const tables = tablesOnPages(bands, props as ReportProperties);
  const onPages = new Set(tables.map((el) => el.uuid).filter(Boolean));
  const { count, countPages } = specialPages(props);
  let changed = false;

  // Deleted tables: back to name-only rows
  if (toc.list.follow) {
    const shown = new Map(parts.flatMap((l) => l.list.entries.filter((e) => e.key).map((e) => [e.key!, e] as const)));
    for (const uuid of [...(toc.list.tables ?? [])]) {
      if (onPages.has(uuid)) continue;
      toc.list.tables = (toc.list.tables ?? []).filter((k) => k !== uuid);
      if (!toc.list.tables.length) delete toc.list.tables;
      changed = true;
      const entry = shown.get(uuid);
      const id = entry ? (entry.source ?? uuid) : "";
      if (!entry || (toc.list.sourceTables ?? []).some((s) => s.id === id)) {
        renameRowKey(toc.list, uuid, null);
        continue;
      }
      toc.list.sourceTables = [...(toc.list.sourceTables ?? []), { id, title: entry.title }];
      renameRowKey(toc.list, uuid, sourceRowKey(id));
    }
  } else {
    for (const part of parts) {
      for (const entry of part.list.entries) {
        if (entry.kind !== "table" || !entry.key || isSourceRowKey(entry.key) || onPages.has(entry.key)) continue;
        entry.key = sourceRowKey(entry.source ?? entry.key);
        entry.page = "";
        changed = true;
      }
    }
  }

  // Tables put on the pages: their name-only rows link to them
  const taken = new Set([...(toc.list.tables ?? []), ...parts.flatMap((l) => l.list.entries.map((e) => e.key ?? ""))]);
  const tableFor = (id: string) => {
    const table = tables.find((el) => el.type === "table" && el.binding?.sourceId === id && !!el.uuid && !taken.has(el.uuid));
    if (table) taken.add(table.uuid!);
    return table;
  };
  const titled = (table: (typeof tables)[number], title: string) => {
    if (!table.caption && title.trim()) table.caption = defaultCaption(title.trim());
  };
  if (toc.list.follow) {
    for (const source of [...(toc.list.sourceTables ?? [])]) {
      const table = tableFor(source.id);
      if (!table) continue;
      toc.list.sourceTables = (toc.list.sourceTables ?? []).filter((s) => s.id !== source.id);
      if (!toc.list.sourceTables.length) delete toc.list.sourceTables;
      toc.list.tables = [...(toc.list.tables ?? []), table.uuid!];
      renameRowKey(toc.list, sourceRowKey(source.id), table.uuid!);
      titled(table, source.title);
      changed = true;
    }
    return changed;
  }
  for (const part of parts) {
    for (const entry of part.list.entries) {
      if (!isSourceRowKey(entry.key)) continue;
      const id = entry.key!.slice(SOURCE_ROW_PREFIX.length);
      const table = tableFor(id);
      if (!table) continue;
      entry.key = table.uuid!;
      entry.source = id;
      if (!entry.page) entry.page = String((table.pageIndex ?? 0) + 1 - (countPages ? 0 : count));
      titled(table, entry.title);
      changed = true;
    }
  }
  return changed;
}

// Both, in order (the lists read the headings' new numbers)
export function syncHeadings(bands: Band[], props: SyncProps): boolean {
  const linked = syncTableRows(bands, props);
  const renumbered = renumberHeadings(bands, props);
  const lists = syncFollowingLists(bands, props);
  const detail = detailOf(bands);
  const boxed = detail ? syncBoxedLists(bands, props, detail.elements) : false;
  const decorations = fitListDecorations(bands, props);
  return linked || renumbered || lists || boxed || decorations;
}

// ---------------------------------------------------------------------------
// PDF bookmarks: each heading's title is a bookmark (sections level 1,
// sub-sections level 2), so PDF viewers list them in their sidebar

export function headingBookmarks(
  bands: Band[],
  props: SyncProps,
): Map<string, { level: number; label: string; expression?: string }> {
  const marks = new Map<string, { level: number; label: string; expression?: string }>();
  // (the tables' titles too: their text fields are written with the tables)
  for (const h of contentsItems(bands, props)) {
    // A heading holding a linked project detail: its bookmark is named with the
    // project's value (an expression, the same one its contents row jumps to)
    const id = h.anchorId ?? h.target?.uuid;
    if (id && h.label) {
      marks.set(id, {
        level: h.entry.level + 1,
        label: h.label,
        ...(h.labelExpression ? { expression: h.labelExpression } : {}),
      });
    }
  }
  return marks;
}

// ---------------------------------------------------------------------------
// The report property

export function serializeHeadingNumbers(p: Pick<ReportProperties, "headingNumbers"> | undefined): string | null {
  const n = p?.headingNumbers;
  if (!n) return null;
  const d = DEFAULT_HEADING_NUMBERING;
  if (n.style === d.style && (n.word ?? "") === (d.word ?? "") && !n.before && !n.after) return null;
  if (n.style === "word") return JSON.stringify({ style: n.style, word: n.word ?? "" });
  return JSON.stringify({ style: n.style, ...(n.before ? { before: n.before } : {}), ...(n.after ? { after: n.after } : {}) });
}

export function parseHeadingNumbers(value: string | null | undefined): HeadingNumbering | undefined {
  if (!value) return undefined;
  try {
    const raw = JSON.parse(value);
    if (!isSectionStyle(raw?.style)) return undefined;
    if (raw.style === "word") return { style: "word", word: typeof raw.word === "string" ? raw.word.slice(0, 30) : "" };
    const n: HeadingNumbering = { style: raw.style };
    if (typeof raw.before === "string" && raw.before) n.before = raw.before.slice(0, AFFIX_MAX);
    if (typeof raw.after === "string" && raw.after) n.after = raw.after.slice(0, AFFIX_MAX);
    return n;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Contents pages added and removed as a Table of Contents needs them

// A Table of Contents on contents pages with rows that don't fit on its last part
function contentsOverflow(bands: Band[], props: SyncProps): number {
  const detail = detailOf(bands);
  if (!detail) return 0;
  return detail.elements
    .filter((e): e is ContentsListElement => e.type === "contentsList" && !e.list.continues && onContentsPages(props, e))
    .reduce((n, first) => n + followOverflow(bands, props, first), 0);
}

// A new contents page after the last one, a copy of it (same design), its
// lists carrying on their Table of Contents with full room. The caller adds
// one to the report's page count. False when there is nothing to copy
export function addContentsPageCopy(bands: Band[], props: ReportProperties, auto = false): boolean {
  const detail = detailOf(bands);
  const { contents, count } = specialPages(props);
  if (!detail || !contents) return false;
  const source = detail.elements.filter((el) => (el.pageIndex ?? 0) === count - 1);
  shiftPages(detail.elements, count, 1);
  props.contentsPages = contents + 1;
  for (const el of source) {
    const copy = JSON.parse(JSON.stringify(el)) as DesignElement;
    refreshUuids(copy);
    copy.pageIndex = count;
    if (copy.type === "contentsList" && el.type === "contentsList") {
      copy.list.continues = listChain(detail.elements, el)[0]!.uuid;
      copy.list.entries = [];
      if (auto) copy.list.autoPage = true;
      else delete copy.list.autoPage;
      syncContentsListSize(copy);
    }
    detail.elements.push(copy);
  }
  return true;
}

// The same element apart from its id, page and a list's rows
const sameDesign = (a: DesignElement, b: DesignElement) => {
  const strip = (el: DesignElement) =>
    JSON.stringify({ ...el, uuid: undefined, pageIndex: undefined, ...(el.type === "contentsList" ? { list: { ...el.list, entries: [], continues: undefined, autoPage: undefined }, height: undefined } : {}) });
  return strip(a) === strip(b);
};

// The last contents page when it is an unused copy of the one before it (its
// lists empty, nothing added or changed): removed. The caller takes one off
// the report's page count. False when it is kept
export function removeUnusedContentsPage(bands: Band[], props: ReportProperties): boolean {
  const detail = detailOf(bands);
  const { contents, count, cover } = specialPages(props);
  if (!detail || contents < 2) return false;
  const last = count - 1;
  const onLast = detail.elements.filter((el) => (el.pageIndex ?? 0) === last);
  const before = detail.elements.filter((el) => (el.pageIndex ?? 0) === last - 1);
  if (last - 1 < (cover ? 1 : 0)) return false;
  const lists = onLast.filter((e): e is ContentsListElement => e.type === "contentsList");
  // Only a page added by itself (never one the user added)
  if (!lists.length || lists.some((l) => l.list.entries.length || !l.list.continues || !l.list.autoPage)) return false;
  if (onLast.length !== before.length || !onLast.every((el, i) => before[i] && sameDesign(el, before[i]!))) return false;
  detail.elements = detail.elements.filter((el) => (el.pageIndex ?? 0) !== last);
  shiftPages(detail.elements, last + 1, -1);
  props.contentsPages = contents - 1;
  return true;
}

// After a change: contents pages added while a Table of Contents' rows don't
// fit, and unused copies at the end removed. Returns the change in pages
export function fitContentsPages(bands: Band[], props: ReportProperties): number {
  let delta = 0;
  for (let i = 0; i < 20; i++) {
    const over = contentsOverflow(bands, props);
    if (!over) break;
    if (!addContentsPageCopy(bands, props, true)) break;
    delta++;
    syncFollowingLists(bands, props);
    // The new page took nothing (no list of that Table of Contents on it): undo it
    if (contentsOverflow(bands, props) >= over) {
      removeUnusedContentsPage(bands, props);
      delta--;
      break;
    }
  }
  while (delta <= 0 && contentsOverflow(bands, props) === 0 && removeUnusedContentsPage(bands, props)) {
    delta--;
    syncFollowingLists(bands, props);
  }
  return delta;
}
