// Ready-made designs for the cover page, the contents pages and the last page.
// They come in matching families (DESIGN_FAMILIES): a cover, a contents page
// and a last page sharing colours, bars and lines, offered together.
// A cover design is one box (frame) the size of the printable page holding its
// parts (photos, colour panels, logo spot, title texts), so it is moved and
// edited like any box. A contents design is a few ordinary elements: a heading
// and one or two Contents lists. Everything stays editable.

import type { Band, ContentsEntry, DesignElement, FrameElement } from "@/types";
import { createElement } from "@/components/elements/ElementRegistry";
import { frame, isBoxPart, photo, releaseBoxPart, text, type FrameTemplateContext, type TextOptions } from "./framePresets";
import { buildContentsList, SECTION_HEADING_PROPERTY } from "./contentsList";
import { FIT_LIST_PROPERTY } from "./headingSync";
import { LOCATION_PROPERTY } from "./location/locationElement";
import { makeDateElement } from "./dateElement";

export const DESIGN_COLORS = {
  navy: "#14284B",
  accent: "#F2A900",
  light: "#EEF2F7",
  line: "#D0D5DD",
  muted: "#6B7280",
  ink: "#111827",
  white: "#FFFFFF",
  burgundy: "#6B1F2A",
  cream: "#FBF8F1",
  gold: "#B8902F",
  paleGold: "#F3EAD3",
  slate: "#F4F6FA",
} as const;

export const COVER_DESIGN_TYPES = [
  "coverClassic",
  // Text, colour and lines only (2026-12-02: shown while pictures are hidden)
  "coverNavyPage",
  "coverSplit",
  "coverTopBar",
  "coverBottomPanel",
  "coverGoldLines",
  "coverBurgundyBand",
  "coverBigNumber",
  "coverDetailsBox",
  "coverSteps",
  "coverCentrePanel",
  "coverPhotoPanel",
  "coverFullPhoto",
  "coverMinimal",
  "coverColourBlock",
  "coverProjectCard",
  "coverOfficial",
  "coverBand",
  "coverStripe",
  "coverFramed",
  "coverPhotoStrip",
] as const;
export type CoverDesignType = (typeof COVER_DESIGN_TYPES)[number];
export const isCoverDesignType = (type: string): type is CoverDesignType =>
  (COVER_DESIGN_TYPES as readonly string[]).includes(type);

export const CONTENTS_DESIGN_TYPES = [
  "contentsPlain",
  "contentsRegal",
  "contentsHeritage",
  "contentsNavyCrown",
  "contentsGoldCorners",
  "contentsTwoColumns",
  "contentsLedger",
  "contentsCard",
  "contentsElegant",
  "contentsStatesman",
  "contentsBurgundy",
  // Matching the text-only covers (2026-12-04)
  "contentsNavyPage",
  "contentsSplit",
  "contentsBottomPanel",
  "contentsBigNumber",
  "contentsSteps",
] as const;
export type ContentsDesignType = (typeof CONTENTS_DESIGN_TYPES)[number];
export const isContentsDesignType = (type: string): type is ContentsDesignType =>
  (CONTENTS_DESIGN_TYPES as readonly string[]).includes(type);

// Last-page designs: one per cover of text, colour and lines (2026-12-04)
export const LAST_DESIGN_TYPES = [
  "lastClassic",
  "lastNavyPage",
  "lastSplit",
  "lastTopBar",
  "lastBottomPanel",
  "lastGoldLines",
  "lastBurgundyBand",
  "lastBigNumber",
  "lastDetailsBox",
  "lastSteps",
  "lastCentrePanel",
] as const;
export type LastDesignType = (typeof LAST_DESIGN_TYPES)[number];
export const isLastDesignType = (type: string): type is LastDesignType =>
  (LAST_DESIGN_TYPES as readonly string[]).includes(type);

// Designs that belong together: the cover, contents page and last page of one look
export interface DesignFamily {
  cover: CoverDesignType;
  contents?: ContentsDesignType;
  last?: LastDesignType;
}
export const DESIGN_FAMILIES: DesignFamily[] = [
  { cover: "coverClassic", contents: "contentsPlain", last: "lastClassic" },
  { cover: "coverNavyPage", contents: "contentsNavyPage", last: "lastNavyPage" },
  { cover: "coverSplit", contents: "contentsSplit", last: "lastSplit" },
  { cover: "coverTopBar", contents: "contentsNavyCrown", last: "lastTopBar" },
  { cover: "coverBottomPanel", contents: "contentsBottomPanel", last: "lastBottomPanel" },
  { cover: "coverGoldLines", contents: "contentsHeritage", last: "lastGoldLines" },
  { cover: "coverBurgundyBand", contents: "contentsBurgundy", last: "lastBurgundyBand" },
  { cover: "coverBigNumber", contents: "contentsBigNumber", last: "lastBigNumber" },
  { cover: "coverDetailsBox", contents: "contentsLedger", last: "lastDetailsBox" },
  { cover: "coverSteps", contents: "contentsSteps", last: "lastSteps" },
  { cover: "coverCentrePanel", contents: "contentsCard", last: "lastCentrePanel" },
  { cover: "coverFramed", contents: "contentsRegal" },
  { cover: "coverOfficial", contents: "contentsStatesman" },
];

export type DesignPageKind = keyof DesignFamily;

// The family a design belongs to (null: a design without partners)
export const familyOf = (id: string | undefined): DesignFamily | null =>
  (id && DESIGN_FAMILIES.find((f) => f.cover === id || f.contents === id || f.last === id)) || null;

// The design of `kind` matching design `id` (null: none)
export const matchingDesign = (id: string | undefined, kind: DesignPageKind): string | null =>
  familyOf(id)?.[kind] ?? null;

const ph = (ctx: FrameTemplateContext, key: string) => ctx.t(`pageDesigns.placeholder.${key}`);

// A filled shape without outline
function block(x: number, y: number, width: number, height: number, color: string, radius = 0): DesignElement {
  return createElement("rectangle", {
    uuid: crypto.randomUUID(),
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    mode: "Opaque",
    backcolor: color,
    ...(radius ? { radius } : {}),
    pen: { lineWidth: 0, lineStyle: "Solid", lineColor: color },
  } as Partial<DesignElement>);
}

// The report's month ("October 2026"): a Date showing the month the report is printed in
const PERIOD_DATE = { when: "thisMonth", format: "monthYear" } as const;
const asPeriod = (el: DesignElement, key: string) => (key === "period" ? makeDateElement(el, PERIOD_DATE) : el);

// Text parts are at least 1.45 x the font size tall: JasperReports leaves out
// text whose first line doesn't fit (Noto Sans SC). The period is a Date.
function label(ctx: FrameTemplateContext, key: string, o: Omit<TextOptions, "text" | "height"> & { height?: number }): DesignElement {
  const el = text({
    ...o,
    x: Math.round(o.x),
    y: Math.round(o.y),
    width: Math.round(o.width),
    height: Math.max(o.height ?? 0, Math.ceil(o.fontSize * 1.45) + 2),
    text: ph(ctx, key),
  });
  releaseBoxPart(el);
  return asPeriod(el, key);
}

// An outline without fill (frame lines on formal covers)
function outline(x: number, y: number, width: number, height: number, color: string, lineWidth: number): DesignElement {
  return createElement("rectangle", {
    uuid: crypto.randomUUID(),
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    mode: "Transparent",
    pen: { lineWidth, lineStyle: "Solid", lineColor: color },
  } as Partial<DesignElement>);
}

const pic = (x: number, y: number, w: number, h: number): DesignElement => {
  const el = photo(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  releaseBoxPart(el);
  return el;
};

// A box made by a design (a coloured panel holding its texts and photos); kept
// as a box when a report is opened (old cover boxes are unwrapped)
export const DESIGN_BOX_PROPERTY = "com.cdp.design.box";

const inside = (e: DesignElement, p: DesignElement) =>
  e.x >= p.x - 0.5 && e.y >= p.y - 0.5 && e.x + e.width <= p.x + p.width + 0.5 && e.y + e.height <= p.y + p.height + 0.5;

// Rule for designs: a coloured panel with things on it is a box (frame) holding
// them, so clicking the panel never hides its texts and they move with it. A
// rectangle is only used when nothing sits on it (bars, rules, outlines, and
// page-wide backgrounds). Each item goes into the smallest panel around it;
// Contents lists never go in a box; boxes don't nest (a panel that holds
// things stays on its own, drawn above the larger panel).
export function boxUp(parts: DesignElement[], pageWidth: number, pageHeight: number): DesignElement[] {
  const isPanel = (e: DesignElement) =>
    e.type === "rectangle" && e.mode === "Opaque" && e.width * e.height < pageWidth * pageHeight * 0.9;
  const owner = new Map<DesignElement, DesignElement>();
  parts.forEach((e, i) => {
    if (e.type === "contentsList") return;
    let best: DesignElement | undefined;
    for (const p of parts.slice(0, i)) {
      if (isPanel(p) && inside(e, p) && (!best || p.width * p.height < best.width * best.height)) best = p;
    }
    if (best) owner.set(e, best);
  });
  const holders = new Set(owner.values());
  // A panel holding things stays on its own (no box inside a box)
  for (const h of holders) owner.delete(h);
  const used = new Set([...owner.values()]);
  const out: DesignElement[] = [];
  for (const e of parts) {
    if (owner.has(e)) continue;
    if (!used.has(e)) {
      out.push(e);
      continue;
    }
    const r = e as DesignElement & { radius?: number; pen?: { lineWidth: number; lineStyle: string; lineColor: string } };
    const children = parts
      .filter((c) => owner.get(c) === e)
      .map((c) => ({ ...c, x: Math.round(c.x - e.x), y: Math.round(c.y - e.y) }) as DesignElement);
    const box: FrameElement = {
      ...frame(e.width, e.height, { mode: "Opaque", backcolor: e.backcolor ?? DESIGN_COLORS.white, box: r.pen?.lineWidth ? { pen: r.pen as never } : undefined }, children),
      uuid: crypto.randomUUID(),
      x: e.x,
      y: e.y,
      ...(r.radius ? { radius: r.radius } : {}),
      properties: [{ name: DESIGN_BOX_PROPERTY, value: "true" }],
    };
    out.push(box);
  }
  return out;
}

// Cover page elements are placed on the page so every title, photo and shape
// can be moved, resized and edited; coloured panels hold what sits on them
function page(ctx: FrameTemplateContext, parts: DesignElement[]): DesignElement[] {
  for (const part of parts) releaseBoxPart(part);
  return boxUp(parts, ctx.availableWidth, ctx.availableHeight);
}

// Just the words, in black: report title, a thin rule, project and date in the
// middle, who it is for / by at the foot; no colours, no pictures
function classic(ctx: FrameTemplateContext): DesignElement[] {
  const P = Math.max(ctx.inset ?? 0, 24);
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const tw = W - 2 * P;
  const black = "#000000";
  const center = { textAlignment: "Center" as const };
  const top = Math.round(H * 0.34);
  return page(ctx, [
    label(ctx, "reportTitle", { x: P, y: top, width: tw, fontSize: 26, isBold: true, forecolor: black, ...center }),
    block(W / 2 - 60, top + 52, 120, 1, black),
    label(ctx, "projectName", { x: P, y: top + 70, width: tw, fontSize: 16, forecolor: black, ...center }),
    label(ctx, "period", { x: P, y: top + 100, width: tw, fontSize: 12, forecolor: black, ...center }),
    label(ctx, "preparedFor", { x: P, y: H - P - 64, width: tw, fontSize: 10, forecolor: black, ...center }),
    label(ctx, "preparedBy", { x: P, y: H - P - 42, width: tw, fontSize: 10, forecolor: black, ...center }),
  ]);
}

// Like the sample report: photos on the left, a navy panel with logo and title
function photoPanel(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const split = W * 0.62;
  const px = split + 22;
  const pw = W - split - 44;
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    pic(0, 0, split, H / 2),
    pic(0, H / 2, split, H / 2),
    block(split, 0, W - split, H, DESIGN_COLORS.navy),
    pic(px, H * 0.28, pw, 54),
    label(ctx, "projectName", { x: px, y: H * 0.6, width: pw, fontSize: 16, isBold: true, ...white }),
    label(ctx, "reportType", { x: px, y: H * 0.7, width: pw, fontSize: 14, isBold: true, ...white }),
    label(ctx, "reportNumber", { x: px, y: H * 0.7 + 22, width: pw, fontSize: 14, isBold: true, ...white }),
    label(ctx, "period", { x: px, y: H * 0.88, width: pw, fontSize: 12, ...white }),
  ]);
}

// One large photo, a dark title band at the bottom
function fullPhoto(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const bandTop = H - 200;
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    pic(0, 0, W, bandTop),
    block(0, bandTop, W, 200, DESIGN_COLORS.navy),
    block(32, bandTop + 32, 64, 4, DESIGN_COLORS.accent),
    label(ctx, "projectName", { x: 32, y: bandTop + 48, width: W - 220, fontSize: 24, isBold: true, ...white }),
    label(ctx, "reportTitle", { x: 32, y: bandTop + 96, width: W - 220, fontSize: 14, ...white }),
    label(ctx, "period", { x: 32, y: bandTop + 130, width: W - 220, fontSize: 12, forecolor: DESIGN_COLORS.accent }),
    pic(W - 172, bandTop + 52, 140, 56),
  ]);
}

// Logo, a large title with an accent line, and who it is for / by at the foot
function minimal(ctx: FrameTemplateContext): DesignElement[] {
  const P = ctx.inset ?? 0;
  const W = ctx.availableWidth - 2 * P;
  const H = ctx.availableHeight - P;
  const top = H * 0.32;
  return page(ctx, [
    pic(P, P, 150, 60),
    label(ctx, "reportTitle", { x: P, y: top, width: W, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "projectName", { x: P, y: top + 26, width: W, fontSize: 30, isBold: true, forecolor: DESIGN_COLORS.navy }),
    block(P, top + 86, 80, 4, DESIGN_COLORS.accent),
    label(ctx, "period", { x: P, y: top + 104, width: W, fontSize: 14, forecolor: DESIGN_COLORS.muted }),
    block(P, H - 78, W, 1, DESIGN_COLORS.line),
    label(ctx, "preparedFor", { x: P, y: H - 64, width: W, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "preparedBy", { x: P, y: H - 40, width: W, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
  ]);
}

// A navy top half with the title, a photo below, project details at the foot
function colourBlock(ctx: FrameTemplateContext): DesignElement[] {
  const P = ctx.inset ?? 0;
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const half = H * 0.48;
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    block(0, 0, W, half, DESIGN_COLORS.navy),
    pic(W - 162, 30, 132, 52),
    label(ctx, "reportTitle", { x: 32, y: half * 0.5, width: W - 64, fontSize: 13, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "projectName", { x: 32, y: half * 0.5 + 26, width: W - 64, fontSize: 28, isBold: true, ...white }),
    label(ctx, "period", { x: 32, y: half * 0.5 + 78, width: W - 64, fontSize: 13, ...white }),
    pic(0, half, W, H * 0.4),
    label(ctx, "client", { x: P, y: H - P - 64, width: Math.floor(W / 2) - P, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "location", { x: Math.floor(W / 2), y: H - P - 64, width: W - Math.floor(W / 2) - P, fontSize: 10, forecolor: DESIGN_COLORS.ink, textAlignment: "Right" }),
    label(ctx, "preparedBy", { x: P, y: H - P - 40, width: W - 2 * P, fontSize: 10, forecolor: DESIGN_COLORS.muted }),
  ]);
}

// A soft page with a centred rounded card holding the title and key facts
function projectCard(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const cx = W * 0.1;
  const cw = W * 0.8;
  const cy = H * 0.2;
  const center = { textAlignment: "Center" as const };
  const card = createElement("rectangle", {
    uuid: crypto.randomUUID(),
    x: Math.round(cx),
    y: Math.round(cy),
    width: Math.round(cw),
    height: Math.round(H * 0.56),
    mode: "Opaque",
    backcolor: DESIGN_COLORS.white,
    radius: 14,
    pen: { lineWidth: 1, lineStyle: "Solid", lineColor: DESIGN_COLORS.line },
  } as Partial<DesignElement>);
  return page(ctx, [
    block(0, 0, W, H, DESIGN_COLORS.light),
    card,
    pic(W / 2 - 70, cy + 32, 140, 56),
    label(ctx, "projectName", { x: cx + 24, y: cy + 120, width: cw - 48, fontSize: 24, isBold: true, forecolor: DESIGN_COLORS.navy, ...center }),
    label(ctx, "reportTitle", { x: cx + 24, y: cy + 166, width: cw - 48, fontSize: 13, forecolor: DESIGN_COLORS.muted, ...center }),
    block(W / 2 - 30, cy + 198, 60, 4, DESIGN_COLORS.accent),
    label(ctx, "period", { x: cx + 24, y: cy + 214, width: cw - 48, fontSize: 13, forecolor: DESIGN_COLORS.ink, ...center }),
    label(ctx, "client", { x: cx + 24, y: cy + 270, width: cw - 48, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...center }),
    label(ctx, "location", { x: cx + 24, y: cy + 290, width: cw - 48, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...center }),
    label(ctx, "contractSum", { x: cx + 24, y: cy + 310, width: cw - 48, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...center }),
  ]);
}

// ---- Formal covers for government reports ----

// Centred crest (logo), ministry, title, a gold rule; navy and gold bars top and bottom
function official(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const P = Math.max(ctx.inset ?? 0, 24);
  const tw = W - 2 * P;
  const center = { textAlignment: "Center" as const };
  return page(ctx, [
    block(0, 0, W, 10, DESIGN_COLORS.navy),
    block(0, 10, W, 3, DESIGN_COLORS.accent),
    pic(W / 2 - 50, H * 0.1, 100, 100),
    label(ctx, "ministry", { x: P, y: H * 0.1 + 116, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.navy, ...center }),
    label(ctx, "agency", { x: P, y: H * 0.1 + 136, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.muted, ...center }),
    label(ctx, "reportTitle", { x: P, y: H * 0.42, width: tw, fontSize: 24, isBold: true, forecolor: DESIGN_COLORS.navy, ...center }),
    block(W / 2 - 40, H * 0.42 + 48, 80, 3, DESIGN_COLORS.accent),
    label(ctx, "projectName", { x: P, y: H * 0.42 + 64, width: tw, fontSize: 14, isBold: true, forecolor: DESIGN_COLORS.ink, ...center }),
    label(ctx, "period", { x: P, y: H * 0.42 + 90, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.muted, ...center }),
    label(ctx, "preparedBy", { x: P, y: H - 74, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...center }),
    label(ctx, "documentNo", { x: P, y: H - 54, width: tw, fontSize: 9, forecolor: DESIGN_COLORS.muted, ...center }),
    block(0, H - 13, W, 3, DESIGN_COLORS.accent),
    block(0, H - 10, W, 10, DESIGN_COLORS.navy),
  ]);
}

// Logo and ministry on white, a navy band across the middle with the title, details below
function band(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const P = Math.max(ctx.inset ?? 0, 28);
  const tw = W - 2 * P;
  const top = Math.round(H * 0.3);
  const bandH = Math.round(H * 0.3);
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    pic(P, P, 70, 70),
    label(ctx, "ministry", { x: P + 84, y: P + 14, width: tw - 84, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.navy }),
    label(ctx, "agency", { x: P + 84, y: P + 34, width: tw - 84, fontSize: 10, forecolor: DESIGN_COLORS.muted }),
    block(0, top, W, bandH, DESIGN_COLORS.navy),
    block(0, top + bandH, W, 4, DESIGN_COLORS.accent),
    label(ctx, "reportType", { x: P, y: top + bandH * 0.22, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "reportTitle", { x: P, y: top + bandH * 0.22 + 24, width: tw, fontSize: 26, isBold: true, ...white }),
    label(ctx, "projectName", { x: P, y: top + bandH * 0.22 + 70, width: tw, fontSize: 14, ...white }),
    label(ctx, "period", { x: P, y: top + bandH + 30, width: tw, fontSize: 13, isBold: true, forecolor: DESIGN_COLORS.navy }),
    label(ctx, "client", { x: P, y: top + bandH + 60, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "location", { x: P, y: top + bandH + 80, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "contractSum", { x: P, y: top + bandH + 100, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    block(P, H - 60, tw, 1, DESIGN_COLORS.line),
    label(ctx, "preparedBy", { x: P, y: H - 50, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.muted }),
  ]);
}

// A navy stripe with a gold edge down the left, everything aligned beside it
function stripe(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const P = Math.max(ctx.inset ?? 0, 24);
  const x = 74;
  const tw = W - x - P;
  return page(ctx, [
    block(0, 0, 36, H, DESIGN_COLORS.navy),
    block(36, 0, 6, H, DESIGN_COLORS.accent),
    pic(x, P + 10, 140, 56),
    label(ctx, "ministry", { x, y: H * 0.3, width: tw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.muted }),
    label(ctx, "reportTitle", { x, y: H * 0.3 + 24, width: tw, fontSize: 28, isBold: true, forecolor: DESIGN_COLORS.navy, height: 82 }),
    block(x, H * 0.3 + 116, 90, 4, DESIGN_COLORS.accent),
    label(ctx, "projectName", { x, y: H * 0.3 + 134, width: tw, fontSize: 15, isBold: true, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "period", { x, y: H * 0.3 + 162, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.muted }),
    label(ctx, "preparedFor", { x, y: H - 70, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "preparedBy", { x, y: H - 48, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
  ]);
}

// A double frame (navy outside, gold inside) with everything centred, like a certificate
function framed(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const o = Math.max(ctx.inset ?? 0, 16);
  const i = o + 8;
  const P = i + 24;
  const tw = W - 2 * P;
  const center = { textAlignment: "Center" as const };
  return page(ctx, [
    outline(o, o, W - 2 * o, H - 2 * o, DESIGN_COLORS.navy, 2),
    outline(i, i, W - 2 * i, H - 2 * i, DESIGN_COLORS.accent, 0.75),
    pic(W / 2 - 45, H * 0.12, 90, 90),
    label(ctx, "ministry", { x: P, y: H * 0.12 + 104, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.navy, ...center }),
    label(ctx, "reportType", { x: P, y: H * 0.38, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent, ...center }),
    label(ctx, "reportTitle", { x: P, y: H * 0.38 + 24, width: tw, fontSize: 24, isBold: true, forecolor: DESIGN_COLORS.navy, ...center }),
    block(W / 2 - 60, H * 0.38 + 72, 120, 1, DESIGN_COLORS.navy),
    label(ctx, "projectName", { x: P, y: H * 0.38 + 86, width: tw, fontSize: 14, forecolor: DESIGN_COLORS.ink, ...center }),
    label(ctx, "period", { x: P, y: H * 0.38 + 112, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.muted, ...center }),
    label(ctx, "preparedBy", { x: P, y: H - P - 40, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...center }),
    label(ctx, "documentNo", { x: P, y: H - P - 20, width: tw, fontSize: 9, forecolor: DESIGN_COLORS.muted, ...center }),
  ]);
}

// Logo and title on top, a wide photo strip, a navy footer with the date
function photoStrip(ctx: FrameTemplateContext): DesignElement[] {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const P = Math.max(ctx.inset ?? 0, 28);
  const tw = W - 2 * P;
  const stripTop = Math.round(H * 0.42);
  const stripH = Math.round(H * 0.3);
  const footer = 70;
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    pic(P, P, 70, 70),
    label(ctx, "ministry", { x: P + 84, y: P + 14, width: tw - 84, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.navy }),
    label(ctx, "agency", { x: P + 84, y: P + 34, width: tw - 84, fontSize: 10, forecolor: DESIGN_COLORS.muted }),
    label(ctx, "reportType", { x: P, y: H * 0.2, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "reportTitle", { x: P, y: H * 0.2 + 22, width: tw, fontSize: 26, isBold: true, forecolor: DESIGN_COLORS.navy }),
    label(ctx, "projectName", { x: P, y: H * 0.2 + 66, width: tw, fontSize: 14, forecolor: DESIGN_COLORS.ink }),
    pic(0, stripTop, W, stripH),
    block(0, stripTop + stripH, W, 4, DESIGN_COLORS.accent),
    block(0, H - footer, W, footer, DESIGN_COLORS.navy),
    label(ctx, "period", { x: P, y: H - footer + 16, width: tw, fontSize: 13, isBold: true, ...white }),
    label(ctx, "preparedBy", { x: P, y: H - footer + 38, width: tw, fontSize: 10, ...white }),
  ]);
}

// ---- Covers of text, colour and lines only (no pictures, no rounded corners) ----

// The page's size, the margin text keeps from the edges (more on a whole-sheet
// cover: ctx.inset) and the width between those margins
function coverArea(ctx: FrameTemplateContext, least = 28) {
  const W = ctx.availableWidth;
  const H = ctx.availableHeight;
  const P = Math.max(ctx.inset ?? 0, least);
  return { W, H, P, tw: W - 2 * P };
}

const CENTER = { textAlignment: "Center" as const };
const RIGHT = { textAlignment: "Right" as const };
// Light text on dark panels
const ON_DARK = "#C9D3E3";
// Room for n lines of a text at this size (labels are one line tall by default)
const lines = (n: number, fontSize: number) => Math.ceil(n * fontSize * 1.45) + 2;

// A navy page, everything centred in white with a gold rule
function navyPage(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P, tw } = coverArea(ctx);
  const top = Math.round(H * 0.36);
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    block(0, 0, W, H, DESIGN_COLORS.navy),
    label(ctx, "reportType", { x: P, y: H * 0.14, width: tw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.accent, ...CENTER }),
    label(ctx, "reportTitle", { x: P, y: top, width: tw, fontSize: 26, isBold: true, height: lines(2, 26), ...white, ...CENTER }),
    block(W / 2 - 40, top + 84, 80, 3, DESIGN_COLORS.accent),
    label(ctx, "projectName", { x: P, y: top + 102, width: tw, fontSize: 16, ...white, ...CENTER }),
    label(ctx, "period", { x: P, y: top + 132, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.accent, ...CENTER }),
    label(ctx, "preparedFor", { x: P, y: H - P - 60, width: tw, fontSize: 10, forecolor: ON_DARK, ...CENTER }),
    label(ctx, "preparedBy", { x: P, y: H - P - 38, width: tw, fontSize: 10, forecolor: ON_DARK, ...CENTER }),
  ]);
}

// A navy panel down the left with the report number and month, the title beside it
function split(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P } = coverArea(ctx);
  const side = Math.round(W * 0.38);
  const sx = P;
  const sw = side - P - 16;
  const rx = side + 28;
  const rw = W - rx - P;
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    block(0, 0, side, H, DESIGN_COLORS.navy),
    label(ctx, "reportType", { x: sx, y: H * 0.18, width: sw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "reportNumber", { x: sx, y: H * 0.18 + 22, width: sw, fontSize: 30, isBold: true, ...white }),
    block(sx, H * 0.18 + 74, 48, 3, DESIGN_COLORS.accent),
    label(ctx, "period", { x: sx, y: H - P - 52, width: sw, fontSize: 12, isBold: true, ...white }),
    label(ctx, "reportTitle", { x: rx, y: H * 0.36, width: rw, fontSize: 22, isBold: true, height: lines(3, 22), forecolor: DESIGN_COLORS.navy }),
    block(rx, H * 0.36 + 104, 60, 3, DESIGN_COLORS.accent),
    label(ctx, "projectName", { x: rx, y: H * 0.36 + 120, width: rw, fontSize: 14, isBold: true, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "client", { x: rx, y: H * 0.36 + 150, width: rw, fontSize: 10, forecolor: DESIGN_COLORS.muted }),
    label(ctx, "location", { x: rx, y: H * 0.36 + 170, width: rw, fontSize: 10, forecolor: DESIGN_COLORS.muted }),
    label(ctx, "preparedBy", { x: rx, y: H - P - 52, width: rw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
  ]);
}

// A navy bar across the top with the ministry, the title centred below
function topBar(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P, tw } = coverArea(ctx);
  const bar = Math.max(110, P + 76);
  const top = Math.round(H * 0.4);
  return page(ctx, [
    block(0, 0, W, bar, DESIGN_COLORS.navy),
    label(ctx, "ministry", { x: P, y: bar - 66, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.white }),
    label(ctx, "agency", { x: P, y: bar - 42, width: tw, fontSize: 10, forecolor: ON_DARK }),
    block(0, bar, W, 4, DESIGN_COLORS.accent),
    label(ctx, "reportTitle", { x: P, y: top, width: tw, fontSize: 26, isBold: true, height: lines(2, 26), forecolor: DESIGN_COLORS.navy, ...CENTER }),
    block(W / 2 - 40, top + 84, 80, 3, DESIGN_COLORS.accent),
    label(ctx, "projectName", { x: P, y: top + 102, width: tw, fontSize: 15, isBold: true, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "period", { x: P, y: top + 130, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.muted, ...CENTER }),
    block(P, H - P - 66, tw, 1, DESIGN_COLORS.line),
    label(ctx, "preparedBy", { x: P, y: H - P - 56, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "documentNo", { x: P, y: H - P - 34, width: tw, fontSize: 9, forecolor: DESIGN_COLORS.muted, ...CENTER }),
  ]);
}

// A large title on white, a navy panel across the lower third with the details
function bottomPanel(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P, tw } = coverArea(ctx);
  const panel = Math.round(H * 0.6);
  const white = { forecolor: DESIGN_COLORS.white };
  return page(ctx, [
    label(ctx, "reportType", { x: P, y: H * 0.16, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "reportTitle", { x: P, y: H * 0.16 + 24, width: tw, fontSize: 30, isBold: true, height: lines(2, 30), forecolor: DESIGN_COLORS.navy }),
    block(P, H * 0.16 + 120, 90, 4, DESIGN_COLORS.accent),
    block(0, panel, W, H - panel, DESIGN_COLORS.navy),
    label(ctx, "projectName", { x: P, y: panel + 36, width: tw, fontSize: 18, isBold: true, ...white }),
    label(ctx, "period", { x: P, y: panel + 68, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "client", { x: P, y: panel + 104, width: tw, fontSize: 10, forecolor: ON_DARK }),
    label(ctx, "location", { x: P, y: panel + 124, width: tw, fontSize: 10, forecolor: ON_DARK }),
    label(ctx, "contractSum", { x: P, y: panel + 144, width: tw, fontSize: 10, forecolor: ON_DARK }),
    label(ctx, "preparedBy", { x: P, y: H - P - 30, width: tw, fontSize: 10, ...white }),
  ]);
}

// A cream page, the burgundy title between two gold rules, like a formal letter
function goldLines(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P, tw } = coverArea(ctx);
  const top = Math.round(H * 0.32);
  return page(ctx, [
    block(0, 0, W, H, DESIGN_COLORS.cream),
    label(ctx, "ministry", { x: P, y: P + 24, width: tw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.burgundy, ...CENTER }),
    block(W / 2 - 20, P + 50, 40, 2, DESIGN_COLORS.gold),
    block(P + 30, top, tw - 60, 1, DESIGN_COLORS.gold),
    label(ctx, "reportTitle", { x: P + 30, y: top + 18, width: tw - 60, fontSize: 24, isBold: true, height: lines(2, 24), forecolor: DESIGN_COLORS.burgundy, ...CENTER }),
    block(P + 30, top + 100, tw - 60, 1, DESIGN_COLORS.gold),
    label(ctx, "projectName", { x: P, y: top + 118, width: tw, fontSize: 14, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "period", { x: P, y: top + 144, width: tw, fontSize: 12, isItalic: true, forecolor: DESIGN_COLORS.gold, ...CENTER }),
    label(ctx, "preparedFor", { x: P, y: H - P - 70, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "preparedBy", { x: P, y: H - P - 48, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    block(W / 2 - 20, H - P - 18, 40, 2, DESIGN_COLORS.gold),
  ]);
}

// A burgundy band across the top half with the title, the project's details below
function burgundyBand(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P, tw } = coverArea(ctx);
  const bandH = Math.round(H * 0.44);
  return page(ctx, [
    block(0, 0, W, bandH, DESIGN_COLORS.burgundy),
    label(ctx, "reportType", { x: P, y: bandH - 170, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.paleGold }),
    label(ctx, "reportTitle", { x: P, y: bandH - 146, width: tw, fontSize: 28, isBold: true, height: lines(2, 28), forecolor: DESIGN_COLORS.white }),
    label(ctx, "period", { x: P, y: bandH - 52, width: tw, fontSize: 13, forecolor: DESIGN_COLORS.paleGold }),
    block(0, bandH, W, 5, DESIGN_COLORS.gold),
    label(ctx, "projectName", { x: P, y: bandH + 40, width: tw, fontSize: 16, isBold: true, forecolor: DESIGN_COLORS.burgundy }),
    label(ctx, "client", { x: P, y: bandH + 74, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "location", { x: P, y: bandH + 94, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "contractSum", { x: P, y: bandH + 114, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    block(P, H - P - 48, tw, 1, DESIGN_COLORS.line),
    label(ctx, "preparedBy", { x: P, y: H - P - 38, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.muted }),
  ]);
}

// The report number large in gold beside a navy bar, the title under it
function bigNumber(ctx: FrameTemplateContext): DesignElement[] {
  const { H, P, tw } = coverArea(ctx);
  const top = Math.round(H * 0.2);
  const x = P + 26;
  const w = tw - 26;
  return page(ctx, [
    block(P, top, 6, 290, DESIGN_COLORS.navy),
    label(ctx, "reportNumber", { x, y: top, width: w, fontSize: 52, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "reportTitle", { x, y: top + 92, width: w, fontSize: 22, isBold: true, height: lines(2, 22), forecolor: DESIGN_COLORS.navy }),
    block(x, top + 172, 60, 3, DESIGN_COLORS.navy),
    label(ctx, "projectName", { x, y: top + 190, width: w, fontSize: 14, isBold: true, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "period", { x, y: top + 218, width: w, fontSize: 12, forecolor: DESIGN_COLORS.muted }),
    label(ctx, "preparedFor", { x, y: H - P - 64, width: w, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "preparedBy", { x, y: H - P - 42, width: w, fontSize: 10, forecolor: DESIGN_COLORS.ink }),
  ]);
}

// The title centred, the project's details in an outlined box with rules between them
function detailsBox(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P, tw } = coverArea(ctx);
  const top = Math.round(H * 0.22);
  const bx = P + 30;
  const bw = tw - 60;
  const by = Math.round(H * 0.56);
  const row = 32;
  const keys = ["client", "location", "contractSum", "preparedBy"];
  return page(ctx, [
    label(ctx, "reportType", { x: P, y: top, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent, ...CENTER }),
    label(ctx, "reportTitle", { x: P, y: top + 24, width: tw, fontSize: 26, isBold: true, height: lines(2, 26), forecolor: DESIGN_COLORS.navy, ...CENTER }),
    label(ctx, "projectName", { x: P, y: top + 112, width: tw, fontSize: 15, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "period", { x: P, y: top + 140, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.muted, ...CENTER }),
    outline(bx, by, bw, row * keys.length, DESIGN_COLORS.navy, 1),
    ...keys.slice(1).map((_, i) => block(bx, by + row * (i + 1), bw, 1, DESIGN_COLORS.line)),
    ...keys.map((key, i) => label(ctx, key, { x: bx + 14, y: by + row * i + 8, width: bw - 28, fontSize: 10, forecolor: DESIGN_COLORS.ink })),
  ]);
}

// Navy, gold and grey bars stepping in from the top left and the bottom right
function steps(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H, P, tw } = coverArea(ctx);
  const top = Math.round(H * 0.36);
  return page(ctx, [
    block(0, 0, W * 0.72, 16, DESIGN_COLORS.navy),
    block(0, 22, W * 0.52, 8, DESIGN_COLORS.accent),
    block(0, 36, W * 0.32, 4, DESIGN_COLORS.line),
    label(ctx, "reportType", { x: P, y: top - 26, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent }),
    label(ctx, "reportTitle", { x: P, y: top, width: tw, fontSize: 30, isBold: true, height: lines(2, 30), forecolor: DESIGN_COLORS.navy }),
    label(ctx, "projectName", { x: P, y: top + 100, width: tw, fontSize: 15, isBold: true, forecolor: DESIGN_COLORS.ink }),
    label(ctx, "period", { x: P, y: top + 128, width: tw, fontSize: 12, forecolor: DESIGN_COLORS.muted }),
    label(ctx, "preparedFor", { x: P, y: H - P - 110, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...RIGHT }),
    label(ctx, "preparedBy", { x: P, y: H - P - 88, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...RIGHT }),
    block(W * 0.68, H - 40, W * 0.32, 4, DESIGN_COLORS.line),
    block(W * 0.48, H - 30, W * 0.52, 8, DESIGN_COLORS.accent),
    block(W * 0.28, H - 16, W * 0.72, 16, DESIGN_COLORS.navy),
  ]);
}

// A soft grey page with a white panel in the middle, edged in navy, holding everything
function centrePanel(ctx: FrameTemplateContext): DesignElement[] {
  const { W, H } = coverArea(ctx);
  const cx = Math.round(W * 0.1);
  const cw = Math.round(W * 0.8);
  const cy = Math.round(H * 0.22);
  const ch = Math.round(H * 0.56);
  const x = cx + 28;
  const w = cw - 56;
  const card = createElement("rectangle", {
    uuid: crypto.randomUUID(),
    x: cx,
    y: cy,
    width: cw,
    height: ch,
    mode: "Opaque",
    backcolor: DESIGN_COLORS.white,
    pen: { lineWidth: 1, lineStyle: "Solid", lineColor: DESIGN_COLORS.line },
  } as Partial<DesignElement>);
  return page(ctx, [
    block(0, 0, W, H, DESIGN_COLORS.slate),
    card,
    block(cx, cy, cw, 6, DESIGN_COLORS.navy),
    label(ctx, "reportType", { x, y: cy + 48, width: w, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent, ...CENTER }),
    label(ctx, "reportTitle", { x, y: cy + 72, width: w, fontSize: 24, isBold: true, height: lines(2, 24), forecolor: DESIGN_COLORS.navy, ...CENTER }),
    block(cx + cw / 2 - 30, cy + 152, 60, 3, DESIGN_COLORS.accent),
    label(ctx, "projectName", { x, y: cy + 170, width: w, fontSize: 15, isBold: true, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "period", { x, y: cy + 198, width: w, fontSize: 12, forecolor: DESIGN_COLORS.muted, ...CENTER }),
    label(ctx, "client", { x, y: cy + 250, width: w, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "location", { x, y: cy + 270, width: w, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...CENTER }),
    label(ctx, "preparedBy", { x, y: cy + ch - 44, width: w, fontSize: 10, forecolor: DESIGN_COLORS.muted, ...CENTER }),
  ]);
}

const COVER_BUILDERS: Record<CoverDesignType, (ctx: FrameTemplateContext) => DesignElement[]> = {
  coverClassic: classic,
  coverNavyPage: navyPage,
  coverSplit: split,
  coverTopBar: topBar,
  coverBottomPanel: bottomPanel,
  coverGoldLines: goldLines,
  coverBurgundyBand: burgundyBand,
  coverBigNumber: bigNumber,
  coverDetailsBox: detailsBox,
  coverSteps: steps,
  coverCentrePanel: centrePanel,
  coverOfficial: official,
  coverBand: band,
  coverStripe: stripe,
  coverFramed: framed,
  coverPhotoStrip: photoStrip,
  coverPhotoPanel: photoPanel,
  coverFullPhoto: fullPhoto,
  coverMinimal: minimal,
  coverColourBlock: colourBlock,
  coverProjectCard: projectCard,
};

export function buildCoverDesign(type: CoverDesignType, ctx: FrameTemplateContext): DesignElement[] {
  return COVER_BUILDERS[type](ctx);
}

// Unwraps old cover frames into direct editable elements on the cover page.
// Only a report with a cover has them (they came with the cover page): on a
// first page that is a normal page, a box with parts (a KPI card, a Section
// Heading…) is the user's box and stays one.
export function unwrapLegacyCoverFrames(bands: Band[], props: { coverPage?: boolean } | undefined): boolean {
  if (!props?.coverPage) return false;
  const detail = bands.find((b) => b.type === "detail");
  if (!detail || !detail.elements) return false;
  let changed = false;
  for (let i = detail.elements.length - 1; i >= 0; i--) {
    const el = detail.elements[i];
    if (
      el &&
      el.type === "frame" &&
      (el.pageIndex ?? 0) === 0 &&
      !(el.properties ?? []).some(
        (p) => p?.name === DESIGN_BOX_PROPERTY || p?.name === SECTION_HEADING_PROPERTY || p?.name === LOCATION_PROPERTY,
      ) &&
      el.elements &&
      el.elements.length > 0 &&
      (el.elements.some(isBoxPart) || (el.width >= 400 && el.height >= 500))
    ) {
      const unwrapped: DesignElement[] = [];
      if ((el.mode === "Opaque" && el.backcolor) || el.box?.pen?.lineWidth) {
        unwrapped.push(
          createElement("rectangle", {
            uuid: crypto.randomUUID(),
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            mode: el.mode ?? "Transparent",
            backcolor: el.backcolor,
            pen: el.box?.pen ?? { lineWidth: 0, lineStyle: "Solid", lineColor: "#000000" },
            pageIndex: 0,
          } as Partial<DesignElement>),
        );
      }
      for (const child of el.elements) {
        releaseBoxPart(child);
        unwrapped.push({
          ...child,
          x: el.x + child.x,
          y: el.y + child.y,
          pageIndex: 0,
        });
      }
      detail.elements.splice(i, 1, ...unwrapped);
      changed = true;
    }
  }
  return changed;
}

// ---------------------------------------------------------------------------
// Contents designs: ordinary elements with their own ids, placed on the page

const own = (el: DesignElement): DesignElement => {
  releaseBoxPart(el);
  return { ...el, uuid: crypto.randomUUID() };
};

const heading = (ctx: FrameTemplateContext, key: string, o: Omit<TextOptions, "text" | "height">) => own(label(ctx, key, o));

// Sample rows: five sections, three of them with sub-sections, so a design
// looks like a real Table of Contents (a list that keeps in step with the
// headings shows the report's own headings instead)
const SAMPLE_ROWS: [key: string, level: 0 | 1][] = [
  ["sample1", 0],
  ["sampleSub1", 1],
  ["sampleSub2", 1],
  ["sample2", 0],
  ["sampleSub3", 1],
  ["sample4", 0],
  ["sample3", 0],
  ["sample5", 0],
];

// `numbers`: the first sections' numbers; later ones follow their pattern
// ("1." → "5.", "01" → "05", "SECTION 1." → "SECTION 5."). Also the Help
// panel's picture of a Table of Contents.
export function sampleEntries(ctx: FrameTemplateContext, numbers: string[]): ContentsEntry[] {
  let section = -1;
  let sub = 0;
  const sectionNo = (n: number) =>
    numbers[n] ?? (numbers[0] ?? "").replace(/\d+/, (d) => String(n + 1).padStart(d.length, "0"));
  return SAMPLE_ROWS.map(([key, level], i) => {
    if (level === 0) {
      section++;
      sub = 0;
    } else sub++;
    return {
      number: level === 0 ? sectionNo(section) : ["i", "ii", "iii"][sub - 1] ?? "",
      title: ph(ctx, key),
      page: String(3 + i + section),
      level,
    };
  });
}

function placedList(x: number, y: number, width: number, entries: ContentsEntry[], patch: Parameters<typeof buildContentsList>[2]) {
  return { ...buildContentsList(width, entries, patch), uuid: crypto.randomUUID(), x: Math.round(x), y: Math.round(y) };
}

// A list centred across the page
const centredList = (W: number, y: number, width: number, entries: ContentsEntry[], patch: Parameters<typeof buildContentsList>[2]) =>
  placedList((W - width) / 2, y, width, entries, patch);

// A decoration that follows the list on its page: "bottom" ends `gap` px below
// the list (panel, divider), "after" starts `gap` px below it (a rule)
const fitList = (el: DesignElement, how: "bottom" | "after", gap: number): DesignElement => ({
  ...el,
  properties: [...(el.properties ?? []), { name: FIT_LIST_PROPERTY, value: `${how}:${gap}` }],
});

const sectionWords = (ctx: FrameTemplateContext) => ["1", "2", "3"].map((n) => ctx.t("pageDesigns.placeholder.sectionN", { n }));

// A centred heading
const title = (ctx: FrameTemplateContext, W: number, y: number, fontSize: number, color: string, key = "tableOfContentsTitle") =>
  heading(ctx, key, { x: 0, y, width: W, fontSize, isBold: true, forecolor: color, textAlignment: "Center" });

// A small centred line of text (project name, document number)
const caption = (ctx: FrameTemplateContext, W: number, y: number, key: string, color: string, fontSize = 9, italic = false) =>
  asPeriod(heading(ctx, key, { x: W * 0.1, y, width: W * 0.8, fontSize, forecolor: color, textAlignment: "Center", isItalic: italic }), key);

// Centred rules: a thick one with a thin one under it
const doubleRule = (W: number, y: number, width: number, thick: string, thin: string) => [
  own(block((W - width) / 2, y, width, 2, thick)),
  own(block((W - width * 0.6) / 2, y + 5, width * 0.6, 1, thin)),
];

// Three small squares in a row: a quiet ornament under a heading
const ornament = (W: number, y: number, color: string) =>
  [-14, -3, 8].map((dx, i) => own(block(W / 2 + dx, y + (i === 1 ? -1 : 0), i === 1 ? 6 : 4, i === 1 ? 6 : 4, color)));

const CONTENTS_BUILDERS: Record<ContentsDesignType, (ctx: FrameTemplateContext) => DesignElement[]> = {
  // Just the contents, in black: sections 1, 2…, sub-sections i, ii…, dotted lines
  contentsPlain: (ctx) => {
    const W = ctx.availableWidth;
    const black = "#000000";
    return [
      title(ctx, W, 40, 20, black),
      centredList(W, 100, Math.round(W * 0.8), sampleEntries(ctx, ["1", "2", "3"]), {
        numberWidth: 30,
        leader: true,
        rowHeight: 26,
        fontSize: 11,
        color: black,
        sectionStyle: "1",
        subStyle: "roman",
      }),
    ];
  },
  // A navy and gold double frame, crest, heading over a double rule, dotted list
  contentsRegal: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.76);
    return [
      own(outline(8, 8, W - 16, H - 16, DESIGN_COLORS.navy, 2)),
      own(outline(15, 15, W - 30, H - 30, DESIGN_COLORS.gold, 0.75)),
      own(pic(W / 2 - 26, 44, 52, 52)),
      title(ctx, W, 108, 22, DESIGN_COLORS.navy),
      ...doubleRule(W, 146, W * 0.4, DESIGN_COLORS.navy, DESIGN_COLORS.gold),
      centredList(W, 180, lw, sampleEntries(ctx, ["1.", "2.", "3."]), { numberWidth: 36, leader: true, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "1." }),
      own(block(W * 0.3, H - 64, W * 0.4, 1, DESIGN_COLORS.gold)),
      caption(ctx, W, H - 56, "projectName", DESIGN_COLORS.muted),
    ];
  },
  // A warm cream page, burgundy heading with a gold ornament, SECTION words
  contentsHeritage: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.8);
    return [
      own(block(0, 0, W, H, DESIGN_COLORS.cream)),
      own(outline(12, 12, W - 24, H - 24, DESIGN_COLORS.gold, 1)),
      caption(ctx, W, 46, "projectName", DESIGN_COLORS.gold, 10),
      title(ctx, W, 66, 24, DESIGN_COLORS.burgundy),
      ...ornament(W, 110, DESIGN_COLORS.gold),
      centredList(W, 140, lw, sampleEntries(ctx, sectionWords(ctx)), { numberWidth: 100, leader: true, rowHeight: 30, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "word" }),
      ...ornament(W, H - 48, DESIGN_COLORS.gold),
    ];
  },
  // A navy crown band with the heading in white, gold edge, navy number boxes
  contentsNavyCrown: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.78);
    return [
      own(block(0, 0, W, 112, DESIGN_COLORS.navy)),
      own(block(0, 112, W, 4, DESIGN_COLORS.accent)),
      caption(ctx, W, 26, "projectName", DESIGN_COLORS.accent, 10),
      title(ctx, W, 46, 24, DESIGN_COLORS.white),
      centredList(W, 156, lw, sampleEntries(ctx, ["01", "02", "03"]), {
        numberWidth: 56,
        leader: true,
        rowHeight: 34,
        fontSize: 11,
        sectionStyle: "01",
        numberFill: DESIGN_COLORS.navy,
        numberColor: DESIGN_COLORS.white,
        color: DESIGN_COLORS.ink,
      }),
      own(block(0, H - 18, W, 4, DESIGN_COLORS.accent)),
      own(block(0, H - 14, W, 14, DESIGN_COLORS.navy)),
    ];
  },
  // A thin gold frame with navy corner squares, heading between two rules
  contentsGoldCorners: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.74);
    const c = 14;
    return [
      own(outline(20, 20, W - 40, H - 40, DESIGN_COLORS.gold, 1)),
      own(block(13, 13, c, c, DESIGN_COLORS.navy)),
      own(block(W - 13 - c, 13, c, c, DESIGN_COLORS.navy)),
      own(block(13, H - 13 - c, c, c, DESIGN_COLORS.navy)),
      own(block(W - 13 - c, H - 13 - c, c, c, DESIGN_COLORS.navy)),
      own(block(W * 0.3, 62, W * 0.4, 1, DESIGN_COLORS.gold)),
      title(ctx, W, 72, 22, DESIGN_COLORS.navy),
      own(block(W * 0.3, 112, W * 0.4, 1, DESIGN_COLORS.gold)),
      centredList(W, 146, lw, sampleEntries(ctx, ["I", "II", "III"]), { numberWidth: 40, leader: true, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "I" }),
    ];
  },
  // Two columns centred as a pair, a gold line between them
  contentsTwoColumns: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const gap = 32;
    const colW = Math.floor((W * 0.9 - gap) / 2);
    const x0 = Math.round((W - (colW * 2 + gap)) / 2);
    const patch = { numberWidth: 30, leader: true, rowHeight: 26, fontSize: 10, color: DESIGN_COLORS.ink, sectionStyle: "1." as const };
    const left = placedList(x0, 150, colW, sampleEntries(ctx, ["1.", "2.", "3."]), patch);
    const right = placedList(x0 + colW + gap, 150, colW, [], { ...patch, continues: left.uuid });
    return [
      own(block(0, 0, W, 6, DESIGN_COLORS.navy)),
      title(ctx, W, 44, 24, DESIGN_COLORS.navy),
      ...doubleRule(W, 88, W * 0.3, DESIGN_COLORS.navy, DESIGN_COLORS.accent),
      caption(ctx, W, 104, "projectName", DESIGN_COLORS.muted),
      fitList(own(block(W / 2 - 0.5, 150, 1, 230, DESIGN_COLORS.gold)), "bottom", 0),
      left,
      right,
      own(block(0, H - 6, W, 6, DESIGN_COLORS.navy)),
    ];
  },
  // An official index: column labels in a navy bar, rows on a pale panel
  contentsLedger: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.82);
    const x = (W - lw) / 2;
    const small = { fontSize: 9, isBold: true, forecolor: DESIGN_COLORS.white };
    return [
      title(ctx, W, 40, 22, DESIGN_COLORS.navy),
      caption(ctx, W, 76, "documentNo", DESIGN_COLORS.muted),
      own(block(x, 112, lw, 26, DESIGN_COLORS.navy)),
      heading(ctx, "colNumber", { x: x + 10, y: 117, width: 60, ...small }),
      heading(ctx, "colTitle", { x: x + 66, y: 117, width: 200, ...small }),
      heading(ctx, "colPage", { x: x + lw - 70, y: 117, width: 60, ...small, textAlignment: "Right" }),
      fitList(own(block(x, 138, lw, 8 * 28 + 16, DESIGN_COLORS.slate)), "bottom", 8),
      placedList(x, 146, lw, sampleEntries(ctx, ["1.0", "2.0", "3.0"]), { numberWidth: 56, leader: false, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "1." }),
      fitList(own(block(x, 138 + 8 * 28 + 16, lw, 2, DESIGN_COLORS.navy)), "after", 8),
      own(block(W * 0.35, H - 40, W * 0.3, 1, DESIGN_COLORS.line)),
      caption(ctx, W, H - 32, "projectName", DESIGN_COLORS.muted, 8),
    ];
  },
  // A white card on a soft page, gold number boxes inside
  contentsCard: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const cw = Math.round(W * 0.84);
    const lw = Math.round(cw - 56);
    return [
      own(block(0, 0, W, H, DESIGN_COLORS.slate)),
      own(block((W - cw) / 2, 50, cw, H - 100, DESIGN_COLORS.white, 12)),
      own(block((W - cw) / 2, 50, cw, 6, DESIGN_COLORS.accent)),
      heading(ctx, "tableOfContentsTitle", { x: (W - cw) / 2 + 16, y: 84, width: cw - 32, fontSize: 22, isBold: true, forecolor: DESIGN_COLORS.navy, textAlignment: "Center" }),
      heading(ctx, "projectName", { x: (W - cw) / 2 + 16, y: 118, width: cw - 32, fontSize: 9, forecolor: DESIGN_COLORS.muted, textAlignment: "Center" }),
      centredList(W, 156, lw, sampleEntries(ctx, ["01", "02", "03"]), {
        numberWidth: 52,
        leader: true,
        rowHeight: 32,
        fontSize: 11,
        sectionStyle: "01",
        numberFill: DESIGN_COLORS.accent,
        numberColor: DESIGN_COLORS.navy,
        color: DESIGN_COLORS.ink,
      }),
    ];
  },
  // Quiet and refined: thin rules above and below, a large light heading
  contentsElegant: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.7);
    return [
      caption(ctx, W, 60, "reportTitle", DESIGN_COLORS.gold, 10),
      heading(ctx, "tableOfContentsTitle", { x: 0, y: 80, width: W, fontSize: 28, forecolor: DESIGN_COLORS.ink, textAlignment: "Center" }),
      own(block((W - 40) / 2, 130, 40, 2, DESIGN_COLORS.gold)),
      own(block((W - lw) / 2, 160, lw, 1, DESIGN_COLORS.line)),
      centredList(W, 172, lw, sampleEntries(ctx, ["1", "2", "3"]), { numberWidth: 30, leader: true, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "1" }),
      fitList(own(block((W - lw) / 2, 172 + 8 * 28 + 12, lw, 1, DESIGN_COLORS.line)), "after", 12),
      caption(ctx, W, H - 40, "period", DESIGN_COLORS.muted, 9, true),
    ];
  },
  // Government style: crest and ministry name, navy bars top and bottom
  contentsStatesman: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.78);
    return [
      own(block(0, 0, W, 8, DESIGN_COLORS.navy)),
      own(block(0, 10, W, 2, DESIGN_COLORS.accent)),
      own(pic(W / 2 - 22, 30, 44, 44)),
      caption(ctx, W, 80, "ministry", DESIGN_COLORS.navy, 10),
      title(ctx, W, 104, 20, DESIGN_COLORS.navy),
      ...doubleRule(W, 138, W * 0.5, DESIGN_COLORS.navy, DESIGN_COLORS.accent),
      centredList(W, 168, lw, sampleEntries(ctx, sectionWords(ctx)), { numberWidth: 100, leader: true, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "word" }),
      caption(ctx, W, H - 38, "documentNo", DESIGN_COLORS.muted, 8),
      own(block(0, H - 12, W, 2, DESIGN_COLORS.accent)),
      own(block(0, H - 8, W, 8, DESIGN_COLORS.navy)),
    ];
  },
  // Burgundy and gold: a deep heading band inside a double frame
  contentsBurgundy: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.76);
    return [
      own(outline(6, 6, W - 12, H - 12, DESIGN_COLORS.burgundy, 2)),
      own(outline(12, 12, W - 24, H - 24, DESIGN_COLORS.gold, 0.75)),
      own(block(W * 0.15, 44, W * 0.7, 64, DESIGN_COLORS.burgundy, 4)),
      heading(ctx, "tableOfContentsTitle", { x: W * 0.15 + 8, y: 60, width: W * 0.7 - 16, fontSize: 22, isBold: true, forecolor: DESIGN_COLORS.white, textAlignment: "Center" }),
      ...ornament(W, 124, DESIGN_COLORS.gold),
      centredList(W, 150, lw, sampleEntries(ctx, ["01", "02", "03"]), {
        numberWidth: 50,
        leader: true,
        rowHeight: 32,
        fontSize: 11,
        sectionStyle: "01",
        numberFill: DESIGN_COLORS.burgundy,
        numberColor: DESIGN_COLORS.white,
        color: DESIGN_COLORS.ink,
      }),
      caption(ctx, W, H - 44, "projectName", DESIGN_COLORS.burgundy, 9, true),
    ];
  },
  // Navy page like its cover: the heading in white over a gold rule, a light list
  contentsNavyPage: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.76);
    return [
      own(block(0, 0, W, H, DESIGN_COLORS.navy)),
      caption(ctx, W, 44, "projectName", DESIGN_COLORS.accent, 10),
      title(ctx, W, 64, 24, DESIGN_COLORS.white),
      own(block(W / 2 - 40, 106, 80, 3, DESIGN_COLORS.accent)),
      centredList(W, 140, lw, sampleEntries(ctx, ["1.", "2.", "3."]), { numberWidth: 36, leader: true, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.white, numberColor: DESIGN_COLORS.accent, sectionStyle: "1." }),
      caption(ctx, W, H - 44, "period", ON_DARK, 9),
    ];
  },
  // A navy panel down the left with the heading, the list beside it
  contentsSplit: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const side = Math.round(W * 0.3);
    const P = 20;
    const rx = side + 24;
    const rw = W - rx - 24;
    return [
      own(block(0, 0, side, H, DESIGN_COLORS.navy)),
      heading(ctx, "tableOfContentsTitle", { x: P, y: H * 0.18, width: side - 2 * P, fontSize: 22, isBold: true, forecolor: DESIGN_COLORS.white }),
      own(block(P, H * 0.18 + 76, 48, 3, DESIGN_COLORS.accent)),
      heading(ctx, "projectName", { x: P, y: H * 0.18 + 92, width: side - 2 * P, fontSize: 10, forecolor: ON_DARK }),
      placedList(rx, Math.round(H * 0.18), rw, sampleEntries(ctx, ["01", "02", "03"]), { numberWidth: 40, leader: true, rowHeight: 30, fontSize: 11, color: DESIGN_COLORS.ink, numberColor: DESIGN_COLORS.accent, sectionStyle: "01" }),
    ];
  },
  // The heading large on white, a navy strip across the foot
  contentsBottomPanel: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.8);
    return [
      caption(ctx, W, 40, "reportType", DESIGN_COLORS.accent, 11),
      title(ctx, W, 60, 28, DESIGN_COLORS.navy),
      own(block(W / 2 - 45, 110, 90, 4, DESIGN_COLORS.accent)),
      centredList(W, 146, lw, sampleEntries(ctx, ["1.", "2.", "3."]), { numberWidth: 36, leader: true, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "1." }),
      own(block(0, H - 56, W, 56, DESIGN_COLORS.navy)),
      heading(ctx, "projectName", { x: W * 0.1, y: H - 38, width: W * 0.8, fontSize: 10, isBold: true, forecolor: DESIGN_COLORS.white, textAlignment: "Center" }),
    ];
  },
  // Big gold numbers, a navy bar beside the heading
  contentsBigNumber: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.8);
    return [
      own(block(W / 2 - 3, 36, 6, 44, DESIGN_COLORS.navy)),
      title(ctx, W, 90, 24, DESIGN_COLORS.navy),
      own(block(W / 2 - 30, 132, 60, 3, DESIGN_COLORS.navy)),
      centredList(W, 160, lw, sampleEntries(ctx, ["01", "02", "03"]), { numberWidth: 48, leader: true, rowHeight: 32, fontSize: 12, color: DESIGN_COLORS.ink, numberColor: DESIGN_COLORS.accent, sectionStyle: "01" }),
      caption(ctx, W, H - 40, "projectName", DESIGN_COLORS.muted, 9),
    ];
  },
  // The cover's stepping bars at the top left and the bottom right
  contentsSteps: (ctx) => {
    const W = ctx.availableWidth;
    const H = ctx.availableHeight;
    const lw = Math.round(W * 0.8);
    return [
      own(block(0, 0, W * 0.72, 16, DESIGN_COLORS.navy)),
      own(block(0, 22, W * 0.52, 8, DESIGN_COLORS.accent)),
      own(block(0, 36, W * 0.32, 4, DESIGN_COLORS.line)),
      title(ctx, W, 70, 26, DESIGN_COLORS.navy),
      caption(ctx, W, 110, "projectName", DESIGN_COLORS.muted, 10),
      centredList(W, 150, lw, sampleEntries(ctx, ["1.", "2.", "3."]), { numberWidth: 36, leader: true, rowHeight: 28, fontSize: 11, color: DESIGN_COLORS.ink, sectionStyle: "1." }),
      own(block(W * 0.68, H - 40, W * 0.32, 4, DESIGN_COLORS.line)),
      own(block(W * 0.48, H - 30, W * 0.52, 8, DESIGN_COLORS.accent)),
      own(block(W * 0.28, H - 16, W * 0.72, 16, DESIGN_COLORS.navy)),
    ];
  },
};

export function buildContentsDesign(type: ContentsDesignType, ctx: FrameTemplateContext): DesignElement[] {
  return boxUp(CONTENTS_BUILDERS[type](ctx), ctx.availableWidth, ctx.availableHeight);
}

// ---------------------------------------------------------------------------
// Last-page designs: closing words, contact details, signatures or document
// control, in the look of the cover they match. Placed like a cover's items
// (coloured panels hold what sits on them).

// Three places to sign side by side (Prepared / Reviewed / Approved by): a line
// to sign on, the role under it, and "Name and date" under that
function signatures(ctx: FrameTemplateContext, x: number, y: number, width: number, color: string, muted: string): DesignElement[] {
  const gap = 18;
  const w = (width - 2 * gap) / 3;
  return ["signPrepared", "signReviewed", "signApproved"].flatMap((key, i) => {
    const cx = x + i * (w + gap);
    return [
      block(cx, y, w, 1, color),
      label(ctx, key, { x: cx, y: y + 6, width: w, fontSize: 9, isBold: true, forecolor: color, ...CENTER }),
      label(ctx, "signName", { x: cx, y: y + 22, width: w, fontSize: 8, forecolor: muted, ...CENTER }),
    ];
  });
}

// The contact lines (name, phone, email, address), one under the other
function contact(ctx: FrameTemplateContext, x: number, y: number, width: number, color: string, align: object = {}, step = 20): DesignElement[] {
  return ["contactName", "contactPhone", "contactEmail", "contactAddress"].map((key, i) =>
    label(ctx, key, { x, y: y + i * step, width, fontSize: 10, forecolor: color, ...align }),
  );
}

// The closing paragraph, three lines of room
const closing = (ctx: FrameTemplateContext, x: number, y: number, width: number, color: string, align: object = {}) =>
  label(ctx, "closingText", { x, y, width, fontSize: 11, height: lines(3, 11), forecolor: color, ...align });

const LAST_BUILDERS: Record<LastDesignType, (ctx: FrameTemplateContext) => DesignElement[]> = {
  // Black words only: "End of report", a thin rule, the closing words, contact at the foot
  lastClassic: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx, 24);
    const black = "#000000";
    const top = Math.round(H * 0.34);
    return page(ctx, [
      label(ctx, "endOfReport", { x: P, y: top, width: tw, fontSize: 22, isBold: true, forecolor: black, ...CENTER }),
      block(W / 2 - 60, top + 46, 120, 1, black),
      closing(ctx, P + 40, top + 64, tw - 80, black, CENTER),
      ...contact(ctx, P, H - P - 100, tw, black, CENTER),
    ]);
  },
  // Navy page, "Thank you" in white over a gold rule, contact centred
  lastNavyPage: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx);
    const top = Math.round(H * 0.32);
    return page(ctx, [
      block(0, 0, W, H, DESIGN_COLORS.navy),
      label(ctx, "thankYou", { x: P, y: top, width: tw, fontSize: 30, isBold: true, forecolor: DESIGN_COLORS.white, ...CENTER }),
      block(W / 2 - 40, top + 56, 80, 3, DESIGN_COLORS.accent),
      closing(ctx, P + 40, top + 76, tw - 80, ON_DARK, CENTER),
      label(ctx, "contactTitle", { x: P, y: H * 0.62, width: tw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.accent, ...CENTER }),
      ...contact(ctx, P, H * 0.62 + 26, tw, DESIGN_COLORS.white, CENTER),
      label(ctx, "companyName", { x: P, y: H - P - 30, width: tw, fontSize: 10, forecolor: ON_DARK, ...CENTER }),
    ]);
  },
  // The navy side panel holds the contact details, the closing words beside it
  lastSplit: (ctx) => {
    const { W, H, P } = coverArea(ctx);
    const side = Math.round(W * 0.38);
    const sx = P;
    const sw = side - P - 16;
    const rx = side + 28;
    const rw = W - rx - P;
    return page(ctx, [
      block(0, 0, side, H, DESIGN_COLORS.navy),
      label(ctx, "contactTitle", { x: sx, y: H * 0.18, width: sw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.accent }),
      block(sx, H * 0.18 + 24, 48, 3, DESIGN_COLORS.accent),
      ...contact(ctx, sx, H * 0.18 + 40, sw, DESIGN_COLORS.white, {}, 22),
      label(ctx, "companyName", { x: sx, y: H - P - 52, width: sw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.white }),
      label(ctx, "thankYou", { x: rx, y: H * 0.36, width: rw, fontSize: 26, isBold: true, forecolor: DESIGN_COLORS.navy }),
      block(rx, H * 0.36 + 50, 60, 3, DESIGN_COLORS.accent),
      closing(ctx, rx, H * 0.36 + 68, rw, DESIGN_COLORS.ink),
      ...signatures(ctx, rx, H - P - 90, rw, DESIGN_COLORS.ink, DESIGN_COLORS.muted),
    ]);
  },
  // The navy bar with the ministry, "End of report" centred, document number at the foot
  lastTopBar: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx);
    const bar = Math.max(110, P + 76);
    const top = Math.round(H * 0.36);
    return page(ctx, [
      block(0, 0, W, bar, DESIGN_COLORS.navy),
      label(ctx, "ministry", { x: P, y: bar - 66, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.white }),
      label(ctx, "agency", { x: P, y: bar - 42, width: tw, fontSize: 10, forecolor: ON_DARK }),
      block(0, bar, W, 4, DESIGN_COLORS.accent),
      label(ctx, "endOfReport", { x: P, y: top, width: tw, fontSize: 24, isBold: true, forecolor: DESIGN_COLORS.navy, ...CENTER }),
      block(W / 2 - 40, top + 48, 80, 3, DESIGN_COLORS.accent),
      closing(ctx, P + 40, top + 66, tw - 80, DESIGN_COLORS.ink, CENTER),
      ...signatures(ctx, P + 20, H * 0.66, tw - 40, DESIGN_COLORS.ink, DESIGN_COLORS.muted),
      block(P, H - P - 66, tw, 1, DESIGN_COLORS.line),
      label(ctx, "companyName", { x: P, y: H - P - 56, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.ink, ...CENTER }),
      label(ctx, "documentNo", { x: P, y: H - P - 34, width: tw, fontSize: 9, forecolor: DESIGN_COLORS.muted, ...CENTER }),
    ]);
  },
  // "Thank you" large on white, the navy panel across the lower part with the contact details
  lastBottomPanel: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx);
    const panel = Math.round(H * 0.6);
    return page(ctx, [
      label(ctx, "thankYou", { x: P, y: H * 0.16, width: tw, fontSize: 32, isBold: true, forecolor: DESIGN_COLORS.navy }),
      block(P, H * 0.16 + 60, 90, 4, DESIGN_COLORS.accent),
      closing(ctx, P, H * 0.16 + 82, tw * 0.8, DESIGN_COLORS.ink),
      block(0, panel, W, H - panel, DESIGN_COLORS.navy),
      label(ctx, "contactTitle", { x: P, y: panel + 36, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.accent }),
      ...contact(ctx, P, panel + 64, tw, ON_DARK),
      label(ctx, "companyName", { x: P, y: H - P - 30, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.white }),
    ]);
  },
  // Cream page, burgundy words between two gold rules, signatures at the foot
  lastGoldLines: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx);
    const top = Math.round(H * 0.3);
    return page(ctx, [
      block(0, 0, W, H, DESIGN_COLORS.cream),
      label(ctx, "ministry", { x: P, y: P + 24, width: tw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.burgundy, ...CENTER }),
      block(W / 2 - 20, P + 50, 40, 2, DESIGN_COLORS.gold),
      block(P + 30, top, tw - 60, 1, DESIGN_COLORS.gold),
      label(ctx, "thankYou", { x: P + 30, y: top + 18, width: tw - 60, fontSize: 26, isBold: true, forecolor: DESIGN_COLORS.burgundy, ...CENTER }),
      block(P + 30, top + 64, tw - 60, 1, DESIGN_COLORS.gold),
      closing(ctx, P + 40, top + 82, tw - 80, DESIGN_COLORS.ink, { ...CENTER, isItalic: true }),
      ...signatures(ctx, P + 20, H - P - 120, tw - 40, DESIGN_COLORS.burgundy, DESIGN_COLORS.muted),
      block(W / 2 - 20, H - P - 18, 40, 2, DESIGN_COLORS.gold),
    ]);
  },
  // The closing words on white, the burgundy band across the lower part with the contact details
  lastBurgundyBand: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx);
    const bandTop = Math.round(H * 0.56);
    return page(ctx, [
      label(ctx, "thankYou", { x: P, y: H * 0.2, width: tw, fontSize: 28, isBold: true, forecolor: DESIGN_COLORS.burgundy }),
      closing(ctx, P, H * 0.2 + 52, tw * 0.85, DESIGN_COLORS.ink),
      block(0, bandTop - 5, W, 5, DESIGN_COLORS.gold),
      block(0, bandTop, W, H - bandTop, DESIGN_COLORS.burgundy),
      label(ctx, "contactTitle", { x: P, y: bandTop + 40, width: tw, fontSize: 12, isBold: true, forecolor: DESIGN_COLORS.paleGold }),
      ...contact(ctx, P, bandTop + 68, tw, DESIGN_COLORS.white),
      label(ctx, "companyName", { x: P, y: H - P - 30, width: tw, fontSize: 10, forecolor: DESIGN_COLORS.paleGold }),
    ]);
  },
  // "END" large in gold beside the navy bar, the closing words and contact under it
  lastBigNumber: (ctx) => {
    const { H, P, tw } = coverArea(ctx);
    const top = Math.round(H * 0.2);
    const x = P + 26;
    const w = tw - 26;
    return page(ctx, [
      block(P, top, 6, 250, DESIGN_COLORS.navy),
      label(ctx, "endWord", { x, y: top, width: w, fontSize: 52, isBold: true, forecolor: DESIGN_COLORS.accent }),
      label(ctx, "endOfReport", { x, y: top + 92, width: w, fontSize: 20, isBold: true, forecolor: DESIGN_COLORS.navy }),
      block(x, top + 130, 60, 3, DESIGN_COLORS.navy),
      closing(ctx, x, top + 148, w * 0.9, DESIGN_COLORS.ink),
      ...contact(ctx, x, H - P - 100, w, DESIGN_COLORS.ink),
    ]);
  },
  // Document control: an outlined box of who prepared, reviewed and approved it, the disclaimer under it
  lastDetailsBox: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx);
    const top = Math.round(H * 0.16);
    const bx = P + 30;
    const bw = tw - 60;
    const by = top + 70;
    const row = 32;
    const keys = ["docPreparedBy", "docReviewedBy", "docApprovedBy", "docRevision", "docIssued"];
    return page(ctx, [
      label(ctx, "docControlTitle", { x: P, y: top, width: tw, fontSize: 22, isBold: true, forecolor: DESIGN_COLORS.navy, ...CENTER }),
      block(W / 2 - 30, top + 44, 60, 3, DESIGN_COLORS.accent),
      outline(bx, by, bw, row * keys.length, DESIGN_COLORS.navy, 1),
      ...keys.slice(1).map((_, i) => block(bx, by + row * (i + 1), bw, 1, DESIGN_COLORS.line)),
      ...keys.map((key, i) => label(ctx, key, { x: bx + 14, y: by + row * i + 8, width: bw - 28, fontSize: 10, forecolor: DESIGN_COLORS.ink })),
      label(ctx, "disclaimer", { x: bx, y: by + row * keys.length + 30, width: bw, fontSize: 9, height: lines(3, 9), forecolor: DESIGN_COLORS.muted, ...CENTER }),
      label(ctx, "endOfReport", { x: P, y: H - P - 40, width: tw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.navy, ...CENTER }),
    ]);
  },
  // The cover's stepping bars, the closing words, contact at the right
  lastSteps: (ctx) => {
    const { W, H, P, tw } = coverArea(ctx);
    const top = Math.round(H * 0.34);
    return page(ctx, [
      block(0, 0, W * 0.72, 16, DESIGN_COLORS.navy),
      block(0, 22, W * 0.52, 8, DESIGN_COLORS.accent),
      block(0, 36, W * 0.32, 4, DESIGN_COLORS.line),
      label(ctx, "thankYou", { x: P, y: top, width: tw, fontSize: 30, isBold: true, forecolor: DESIGN_COLORS.navy }),
      closing(ctx, P, top + 56, tw * 0.8, DESIGN_COLORS.ink),
      label(ctx, "contactTitle", { x: P, y: H - P - 170, width: tw, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.accent, ...RIGHT }),
      ...contact(ctx, P, H - P - 146, tw, DESIGN_COLORS.ink, RIGHT),
      block(W * 0.68, H - 40, W * 0.32, 4, DESIGN_COLORS.line),
      block(W * 0.48, H - 30, W * 0.52, 8, DESIGN_COLORS.accent),
      block(W * 0.28, H - 16, W * 0.72, 16, DESIGN_COLORS.navy),
    ]);
  },
  // A white panel on a soft grey page, edged in navy, holding the closing words and contact
  lastCentrePanel: (ctx) => {
    const { W, H } = coverArea(ctx);
    const cx = Math.round(W * 0.1);
    const cw = Math.round(W * 0.8);
    const cy = Math.round(H * 0.22);
    const ch = Math.round(H * 0.56);
    const x = cx + 28;
    const w = cw - 56;
    const card = createElement("rectangle", {
      uuid: crypto.randomUUID(),
      x: cx,
      y: cy,
      width: cw,
      height: ch,
      mode: "Opaque",
      backcolor: DESIGN_COLORS.white,
      pen: { lineWidth: 1, lineStyle: "Solid", lineColor: DESIGN_COLORS.line },
    } as Partial<DesignElement>);
    return page(ctx, [
      block(0, 0, W, H, DESIGN_COLORS.slate),
      card,
      block(cx, cy, cw, 6, DESIGN_COLORS.navy),
      label(ctx, "thankYou", { x, y: cy + 52, width: w, fontSize: 26, isBold: true, forecolor: DESIGN_COLORS.navy, ...CENTER }),
      block(cx + cw / 2 - 30, cy + 100, 60, 3, DESIGN_COLORS.accent),
      closing(ctx, x, cy + 118, w, DESIGN_COLORS.ink, CENTER),
      label(ctx, "contactTitle", { x, y: cy + 210, width: w, fontSize: 11, isBold: true, forecolor: DESIGN_COLORS.accent, ...CENTER }),
      ...contact(ctx, x, cy + 234, w, DESIGN_COLORS.ink, CENTER),
    ]);
  },
};

export function buildLastDesign(type: LastDesignType, ctx: FrameTemplateContext): DesignElement[] {
  return LAST_BUILDERS[type](ctx);
}
