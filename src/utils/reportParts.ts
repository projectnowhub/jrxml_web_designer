// Report parts: ready-made pieces of a monthly project report (header banner,
// page footer, section heading, risk legend, sign-off...). Like the box
// templates in framePresets.ts they are plain JasperReports elements: a frame
// holding its parts (text fields, shapes, images), or a single element.

import type { DesignElement, FrameElement } from "@/types";
import { createElement } from "@/components/elements/ElementRegistry";
import {
  BOX_PART_PROPERTY,
  FRAME_COLORS,
  frame,
  pen,
  photo,
  releaseBoxPart,
  text,
  tint,
  type FrameTemplateContext,
} from "@/utils/framePresets";
import { applyPaginationSettings, buildPaginationElement } from "@/utils/paginationPresets";
import { makeDateElement } from "@/utils/dateElement";
import { buildTablePreset, isTablePresetType, TABLE_PRESET_TYPES, type TablePresetType } from "@/utils/tablePresets";
import { buildContentsList, SECTION_HEADING_PROPERTY, SUB_HEADING_PROPERTY } from "@/utils/contentsList";
import { setAutoNumbered } from "@/utils/headingSync";

export const REPORT_PART_COLORS = {
  banner: "#03053A",
  bannerBars: "#A6A6A6",
  rule: "#7F7F7F",
  ink: "#000000",
} as const;

// Traffic-light colours of the risk legend and status dots
export const STATUS_COLORS = [
  { id: "low", color: "#92D050" },
  { id: "moderate", color: "#FFC000" },
  { id: "high", color: "#FF0000" },
] as const;

// The common report pieces carry their preset's type (the guides find them by it)
export const PRESET_TYPE_PROPERTY = "com.cdp.preset";
export const COMMON_PART_TYPES = [
  "partSignatureBlock",
  "partApprovalBlock",
  "partExecutiveSummary",
  "partKeyPoints",
  "partQuote",
  "partDisclaimer",
  "partSectionDivider",
  "partSummaryCards",
  "partInfoBox",
] as const;
export const SIGNATURE_PART_TYPES: readonly string[] = ["partSignatureBlock", "partApprovalBlock"];
export const TEXT_PART_TYPES: readonly string[] = [
  "partExecutiveSummary",
  "partKeyPoints",
  "partQuote",
  "partDisclaimer",
  "partSectionDivider",
];
// The preset a box was made from (one of COMMON_PART_TYPES), if marked
export const presetTypeOf = (element: { properties?: { name?: string; value?: string }[] }): string | undefined =>
  element.properties?.find((p) => p?.name === PRESET_TYPE_PROPERTY)?.value;

// The Table of Contents tile (one per template)
export const CONTENTS_TILE_TYPE = "partContentsList" as const;

export const REPORT_PART_TYPES = [
  "partReportHeader",
  "partPageFooter",
  "partSectionHeading",
  "partSubHeading",
  "partNote",
  "partRiskLegend",
  "partStatusDot",
  "partSignOff",
  // Common report pieces, made of text, lines and boxes only (no picture, no
  // project detail): sign-offs, text blocks and boxes any report uses
  ...COMMON_PART_TYPES,
  // Tables of the report, as typed tables (utils/tablePresets.ts)
  ...TABLE_PRESET_TYPES,
  CONTENTS_TILE_TYPE,
] as const;

export type ReportPartType = (typeof REPORT_PART_TYPES)[number];

export function isReportPartType(type: string): type is ReportPartType {
  return (REPORT_PART_TYPES as readonly string[]).includes(type);
}

// The band a part goes to when its tile is clicked; others go to the last clicked band
export function reportPartBand(type: ReportPartType): "pageHeader" | "pageFooter" | null {
  if (type === "partReportHeader") return "pageHeader";
  if (type === "partPageFooter") return "pageFooter";
  return null;
}

// Parts spanning the printable width start at the left margin
export function isFullWidthPart(type: ReportPartType): boolean {
  return (
    [
      "partReportHeader",
      "partPageFooter",
      "partSectionHeading",
      "partApprovalBlock",
      "partExecutiveSummary",
      "partKeyPoints",
      "partDisclaimer",
      "partSectionDivider",
      "partSummaryCards",
      "partInfoBox",
    ].includes(type) ||
    isTablePresetType(type)
  );
}

const placeholder = (ctx: FrameTemplateContext, key: string) =>
  ctx.t(`reportParts.placeholder.${key}`);



// A filled shape without an outline, as a part of its box
export function shape(
  type: "rectangle" | "ellipse",
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): DesignElement {
  return createElement(type, {
    uuid: crypto.randomUUID(),
    x,
    y,
    width,
    height,
    mode: "Opaque",
    backcolor: color,
    pen: { lineWidth: 0, lineStyle: "Solid", lineColor: color },
    properties: [{ name: BOX_PART_PROPERTY, value: "true" }],
  } as Partial<DesignElement>);
}

export function rule(x: number, y: number, width: number, lineWidth: number, color: string): DesignElement {
  return createElement("line", {
    uuid: crypto.randomUUID(),
    x,
    y,
    width,
    height: 1,
    lineDirection: "TopDown",
    lineWidth,
    lineColor: color,
    properties: [{ name: BOX_PART_PROPERTY, value: "true" }],
  } as Partial<DesignElement>);
}

// Dark banner across the page: three grey bars, then three lines of white
// title, the last the report's month (a Date: the month it is printed in)
function reportHeader(ctx: FrameTemplateContext): FrameElement {
  const w = ctx.availableWidth;
  const h = 56;
  const textX = 46;
  const line = (y: number, key: string) =>
    text({ x: textX, y, width: w - textX - 10, height: 14, fontSize: 9, isBold: true,
      forecolor: "#FFFFFF", verticalAlignment: "Middle", text: placeholder(ctx, key) });
  return frame(w, h, tint(REPORT_PART_COLORS.banner), [
    shape("rectangle", 0, 11, 36, 5, REPORT_PART_COLORS.bannerBars),
    shape("rectangle", 0, 25, 36, 5, REPORT_PART_COLORS.bannerBars),
    shape("rectangle", 0, 39, 36, 5, REPORT_PART_COLORS.bannerBars),
    line(7, "headerLine1"),
    line(21, "headerLine2"),
    makeDateElement(line(35, "headerLine3"), { when: "thisMonth", format: "monthYear" }),
  ]);
}

// Thin rule, "Page X of N" in the middle, logo on the right
function pageFooter(ctx: FrameTemplateContext): FrameElement {
  const w = ctx.availableWidth;
  const h = 30;
  const logoW = 70;
  const pageNumber = buildPaginationElement("bottomCenter", { fontSize: 7 });
  applyPaginationSettings(pageNumber, { format: "pageXofY", range: "all" });
  Object.assign(pageNumber, {
    x: Math.round((w - pageNumber.width) / 2),
    y: 6,
    height: 14,
    forecolor: REPORT_PART_COLORS.rule,
    properties: [{ name: BOX_PART_PROPERTY, value: "true" }, ...(pageNumber.properties ?? [])],
  });
  return frame(w, h, { box: undefined, mode: "Transparent", backcolor: "#FFFFFF" }, [
    rule(0, 2, w, 0.5, REPORT_PART_COLORS.rule),
    pageNumber,
    photo(w - logoW, 6, logoW, 22),
  ]);
}

// A Heading: "1.  PROJECT DETAILS" (or "SECTION 1." in the report's style).
// About three quarters of the page wide, with a little space inside its left
// edge (the number stays clear of the selection handles) and a short gap
// before the title
function sectionHeading(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth * 0.75);
  const h = 22;
  const pad = 6;
  const gap = 6;
  // Room for "1."; a longer number ("SECTION 1.") widens it (headingSync.ts)
  const numberW = 30;
  const heading = (x: number, width: number, key: string) =>
    text({ x, y: 0, width, height: h, fontSize: 11, isBold: true,
      forecolor: REPORT_PART_COLORS.ink, verticalAlignment: "Middle", text: placeholder(ctx, key) });
  // Marked, so "Fill from my section headings" (Contents list) finds it
  // Its number counts itself (headingSync.ts: "1.", "2."… in the report's style)
  const number = heading(pad, numberW, "sectionNumber");
  setAutoNumbered(number, true);
  const titleX = pad + numberW + gap;
  return {
    ...frame(w, h, { box: undefined, mode: "Transparent", backcolor: "#FFFFFF" }, [
      number,
      heading(titleX, w - titleX - pad, "sectionTitle"),
    ]),
    properties: [{ name: SECTION_HEADING_PROPERTY, value: "true" }],
  };
}

// A single text element, not a box part
export function standaloneText(options: Parameters<typeof text>[0]): DesignElement {
  const element = text(options);
  releaseBoxPart(element);
  return element;
}

// "TOWER A: KEY ACTIVITIES / MILESTONES"
function subHeading(ctx: FrameTemplateContext): DesignElement {
  const element = standaloneText({ x: 0, y: 0, width: 320, height: 14, fontSize: 9, isBold: true, isUnderline: true,
    forecolor: REPORT_PART_COLORS.ink, verticalAlignment: "Middle", text: placeholder(ctx, "subHeading") });
  element.properties = [...(element.properties ?? []), { name: SUB_HEADING_PROPERTY, value: "true" }];
  return element;
}

// Small italic line under a table: "*Per QS Financial Report No.21"
const note = (ctx: FrameTemplateContext) =>
  standaloneText({ x: 0, y: 0, width: 320, height: 13, fontSize: 8, isItalic: true, stretch: true,
    forecolor: REPORT_PART_COLORS.ink, text: placeholder(ctx, "note") });

// Green / amber / red dots, each with its name
function riskLegend(ctx: FrameTemplateContext): FrameElement {
  const dot = 12;
  const h = 16;
  const labelWidths = [50, 64, 48];
  const parts: DesignElement[] = [];
  let x = 0;
  STATUS_COLORS.forEach(({ id, color }, i) => {
    parts.push(shape("ellipse", x, (h - dot) / 2, dot, dot, color));
    parts.push(text({ x: x + dot + 4, y: 0, width: labelWidths[i]!, height: h, fontSize: 7,
      forecolor: REPORT_PART_COLORS.ink, verticalAlignment: "Middle",
      text: placeholder(ctx, `${id}Risk`) }));
    x += dot + 4 + labelWidths[i]! + 6;
  });
  return frame(x - 6, h, { box: undefined, mode: "Transparent", backcolor: "#FFFFFF" }, parts);
}

// One traffic-light dot, for a status column; its colour is picked in Basic Properties
function statusDot(): DesignElement {
  const element = shape("ellipse", 0, 0, 18, 18, STATUS_COLORS[0].color);
  releaseBoxPart(element);
  return element;
}

// Signature picture over a thick line, name and role under it, the date on the
// right (a Date: the day the report is printed, which the user can change)
function signOff(ctx: FrameTemplateContext): FrameElement {
  const w = 340;
  const dateX = 210;
  const dateW = w - dateX;
  const label = (x: number, y: number, width: number, key: string, style: { isBold?: boolean; isItalic?: boolean } = {}) =>
    text({ x, y, width, height: 14, fontSize: 9, forecolor: REPORT_PART_COLORS.ink,
      ...style, text: placeholder(ctx, key) });
  return frame(w, 68, { box: undefined, mode: "Transparent", backcolor: "#FFFFFF" }, [
    photo(0, 0, 130, 34),
    makeDateElement(label(dateX, 20, dateW, "signOffDate"), { when: "printed", format: "dayMonthYear" }),
    rule(0, 36, w, 1.5, REPORT_PART_COLORS.ink),
    label(0, 39, 200, "signOffName", { isBold: true }),
    label(0, 53, 200, "signOffRole", { isItalic: true }),
    label(dateX, 39, dateW, "signOffDateLabel"),
  ]);
}

// ---------------------------------------------------------------------------
// Common report pieces: text, lines and boxes only (no picture, no project
// detail). Texts are at least 1.45 x their size tall (one line of the PDF's font)

const PLAIN = { box: undefined, mode: "Transparent" as const, backcolor: "#FFFFFF" };
const SIGN_INK = "#1F2937";
const SIGN_MUTED = "#6B7280";
const SOFT_FILL = "#F4F6FA";

// An upright line, as a part of its box
function upright(x: number, y: number, height: number, lineWidth: number, color: string): DesignElement {
  return createElement("line", {
    uuid: crypto.randomUUID(),
    x,
    y,
    width: 1,
    height,
    lineDirection: "TopDown",
    lineWidth,
    lineColor: color,
    properties: [{ name: BOX_PART_PROPERTY, value: "true" }],
  } as Partial<DesignElement>);
}

// One person signs: a space to sign in over a line, then their name, position
// and the date, written by hand or typed over
function signatureBlock(ctx: FrameTemplateContext): FrameElement {
  const w = 240;
  const line = (y: number, key: string, style: { isBold?: boolean; fontSize?: number; forecolor?: string } = {}) =>
    text({ x: 0, y, width: w, height: 14, fontSize: style.fontSize ?? 9, isBold: style.isBold,
      forecolor: style.forecolor ?? SIGN_INK, text: placeholder(ctx, key) });
  return frame(w, 92, PLAIN, [
    text({ x: 0, y: 0, width: w, height: 12, fontSize: 8, forecolor: SIGN_MUTED, text: placeholder(ctx, "signatureLabel") }),
    rule(0, 44, w, 1, SIGN_INK),
    line(48, "signOffName", { isBold: true }),
    line(62, "signatureRole"),
    line(76, "signatureDate", { forecolor: SIGN_MUTED }),
  ]);
}

// Three people sign side by side: prepared, reviewed and approved by, each
// with a space to sign over a line, then name, position and date
function approvalBlock(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth);
  const gap = 16;
  const col = Math.floor((w - gap * 2) / 3);
  const parts: DesignElement[] = [];
  ["preparedBy", "reviewedBy", "approvedBy"].forEach((title, i) => {
    const x = i * (col + gap);
    const field = (y: number, key: string) =>
      text({ x, y, width: col, height: 14, fontSize: 8, forecolor: SIGN_MUTED, text: placeholder(ctx, key) });
    parts.push(
      text({ x, y: 0, width: col, height: 14, fontSize: 9, isBold: true, forecolor: SIGN_INK, text: placeholder(ctx, title) }),
      rule(x, 46, col, 1, SIGN_INK),
      field(50, "nameLabel"),
      field(64, "positionLabel"),
      field(78, "dateLabel"),
    );
  });
  return frame(w, 94, PLAIN, parts);
}

// A soft panel with an accent bar: a title and a paragraph that grows with its words
function executiveSummary(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth);
  return frame(w, 82, tint(SOFT_FILL), [
    shape("rectangle", 0, 0, 4, 82, FRAME_COLORS.navy),
    text({ x: 16, y: 10, width: w - 32, height: 17, fontSize: 11, isBold: true, forecolor: FRAME_COLORS.navy,
      text: placeholder(ctx, "summaryTitle") }),
    text({ x: 16, y: 32, width: w - 32, height: 40, fontSize: 9, stretch: true, forecolor: SIGN_INK,
      text: placeholder(ctx, "summaryBody") }),
  ]);
}

// An outlined box: a title and three bullet points
function keyPoints(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth);
  const point = (y: number, key: string) =>
    text({ x: 14, y, width: w - 28, height: 14, fontSize: 9, stretch: true, forecolor: SIGN_INK,
      text: `•  ${placeholder(ctx, key)}` });
  return frame(w, 84, { box: { pen: pen(0.75, FRAME_COLORS.borderLight) }, mode: "Transparent", backcolor: "#FFFFFF" }, [
    text({ x: 14, y: 9, width: w - 28, height: 15, fontSize: 10, isBold: true, forecolor: FRAME_COLORS.navy,
      text: placeholder(ctx, "keyPointsTitle") }),
    point(30, "pointOne"),
    point(46, "pointTwo"),
    point(62, "pointThree"),
  ]);
}

// A statement set apart: an accent bar, the words in italics, who said it
function quote(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth * 0.85);
  return frame(w, 60, PLAIN, [
    shape("rectangle", 0, 0, 4, 60, FRAME_COLORS.accent),
    text({ x: 16, y: 4, width: w - 24, height: 34, fontSize: 11, isItalic: true, stretch: true, forecolor: SIGN_INK,
      text: placeholder(ctx, "quoteText") }),
    text({ x: 16, y: 42, width: w - 24, height: 12, fontSize: 8, forecolor: SIGN_MUTED,
      text: placeholder(ctx, "quoteBy") }),
  ]);
}

// The small print at the end of a report: a thin line and a grey italic paragraph
function disclaimer(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth);
  return frame(w, 38, PLAIN, [
    rule(0, 1, w, 0.5, FRAME_COLORS.borderMuted),
    text({ x: 0, y: 6, width: w, height: 30, fontSize: 7, isItalic: true, stretch: true, forecolor: SIGN_MUTED,
      text: placeholder(ctx, "disclaimerText") }),
  ]);
}

// A title between two lines, to separate the parts of a page
function sectionDivider(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth);
  const h = 18;
  const titleW = 170;
  const side = Math.floor((w - titleW) / 2) - 8;
  return frame(w, h, PLAIN, [
    rule(0, h / 2, side, 0.75, FRAME_COLORS.borderMuted),
    text({ x: Math.round((w - titleW) / 2), y: 2, width: titleW, height: 14, fontSize: 9, isBold: true,
      textAlignment: "Center", verticalAlignment: "Middle", forecolor: FRAME_COLORS.navy,
      text: placeholder(ctx, "dividerTitle") }),
    rule(w - side, h / 2, side, 0.75, FRAME_COLORS.borderMuted),
  ]);
}

// A white card with a thin grey outline, as a part of its box
function outlinedCard(x: number, y: number, width: number, height: number, line: string): DesignElement {
  return createElement("rectangle", {
    uuid: crypto.randomUUID(),
    x,
    y,
    width,
    height,
    mode: "Opaque",
    backcolor: "#FFFFFF",
    pen: { lineWidth: 0.75, lineStyle: "Solid", lineColor: line },
    properties: [{ name: BOX_PART_PROPERTY, value: "true" }],
  } as Partial<DesignElement>);
}

// Three KPI cards side by side in one box, each with its own top colour
function summaryCards(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth);
  const h = 80;
  const gap = 10;
  const cardWidth = Math.floor((w - 2 * gap) / 3);
  const accents = [FRAME_COLORS.reportBlue, FRAME_COLORS.reportGreen, FRAME_COLORS.reportAmber];
  const parts: DesignElement[] = [];
  [1, 2, 3].forEach((n, i) => {
    const left = i * (cardWidth + gap);
    const x = left + 12;
    const width = cardWidth - 24;
    parts.push(
      outlinedCard(left, 0, cardWidth, h, FRAME_COLORS.cardLine),
      shape("rectangle", left, 0, cardWidth, 3, accents[i] ?? FRAME_COLORS.reportBlue),
      text({ x, y: 11, width, height: 12, fontSize: 8, isBold: true, forecolor: FRAME_COLORS.textMuted,
        text: placeholder(ctx, `card${n}Label`) }),
      text({ x, y: 24, width, height: 29, fontSize: 20, isBold: true, forecolor: FRAME_COLORS.navy,
        text: placeholder(ctx, `card${n}Value`) }),
      text({ x, y: 56, width, height: 12, fontSize: 8, forecolor: FRAME_COLORS.textMuted,
        text: placeholder(ctx, "cardCaption") }),
    );
  });
  return frame(w, h, { box: undefined, mode: "Transparent", backcolor: "#FFFFFF" }, parts);
}

// A light blue panel with an accent bar: a short title and a line of information
function infoBox(ctx: FrameTemplateContext): FrameElement {
  const w = Math.round(ctx.availableWidth);
  return frame(w, 54, tint(FRAME_COLORS.tintBlue), [
    shape("rectangle", 0, 0, 4, 54, FRAME_COLORS.reportBlue),
    text({ x: 14, y: 8, width: w - 28, height: 14, fontSize: 9, isBold: true, forecolor: FRAME_COLORS.reportBlueDeep,
      text: placeholder(ctx, "infoTitle") }),
    text({ x: 14, y: 25, width: w - 28, height: 20, fontSize: 9, stretch: true, forecolor: SIGN_INK,
      text: placeholder(ctx, "infoBody") }),
  ]);
}

const BUILDERS: Record<ReportPartType, (ctx: FrameTemplateContext) => DesignElement> = {
  partReportHeader: reportHeader,
  partPageFooter: pageFooter,
  partSectionHeading: sectionHeading,
  partSubHeading: subHeading,
  partNote: note,
  partRiskLegend: riskLegend,
  partStatusDot: statusDot,
  partSignOff: signOff,
  partSignatureBlock: signatureBlock,
  partApprovalBlock: approvalBlock,
  partExecutiveSummary: executiveSummary,
  partKeyPoints: keyPoints,
  partQuote: quote,
  partDisclaimer: disclaimer,
  partSectionDivider: sectionDivider,
  partSummaryCards: summaryCards,
  partInfoBox: infoBox,
  ...(Object.fromEntries(
    TABLE_PRESET_TYPES.map((type) => [type, (ctx: FrameTemplateContext) => buildTablePreset(type, ctx)]),
  ) as Record<TablePresetType, (ctx: FrameTemplateContext) => DesignElement>),
  // Automatic, numbered, plain black (1, 2… / i, ii…, dotted lines), 80% wide
  partContentsList: (ctx) =>
    buildContentsList(Math.round(ctx.availableWidth * 0.8), [], {
      numberWidth: 30,
      rowHeight: 26,
      fontSize: 11,
      color: "#000000",
      sectionStyle: "1",
    }),
};

export function buildReportPart(type: ReportPartType, ctx: FrameTemplateContext): DesignElement {
  const element = BUILDERS[type](ctx);
  if ((COMMON_PART_TYPES as readonly string[]).includes(type)) {
    element.properties = [...(element.properties ?? []), { name: PRESET_TYPE_PROPERTY, value: type }];
  }
  return element;
}
