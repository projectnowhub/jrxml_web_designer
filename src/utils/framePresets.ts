// Frame style presets and ready-made frame templates (cards, sections, page border).
// Everything here produces plain JasperReports frames: a box (pens), a backcolor and
// child text fields, so the result round-trips through JRXML unchanged.

import type { Box, ContentsListData, DesignElement, FrameElement, Pen } from "@/types";
import { createElement } from "@/components/elements/ElementRegistry";
import { DEFAULT_REPORT_FONT } from "@/config/fonts.config";
import { CORNER_NAMES, getElementBoxPadding, type CornerRadii } from "@/utils/elementUtils";
import { minContentsListWidth } from "@/utils/contentsList";
import { SHOW_DOUBLE_LINES } from "@/config/appEnvironment";

// Palette tuned for formal project/government reports: soft tints, thin rules
export const FRAME_COLORS = {
  navy: "#1F3864",
  accent: "#7C5CF7",
  headerDark: "#1B1D29",
  borderLight: "#D0D5DD",
  borderMuted: "#9CA3AF",
  textDark: "#1F2937",
  textMuted: "#6B7280",
  tintInfo: "#EFEEFA",
  tintSuccess: "#E7F5EE",
  tintWarning: "#FCF3E3",
  tintDanger: "#FBE9E9",
  success: "#2E9E5B",
  warning: "#E08A1E",
  danger: "#E5484D",
  // Report colours of the box presets (blue / green / amber / red, never the app's purple)
  reportBlue: "#2563EB",
  reportBlueDeep: "#1D4ED8",
  reportGreen: "#16A34A",
  reportAmber: "#D97706",
  reportRed: "#DC2626",
  reportRedDeep: "#B91C1C",
  cardLine: "#E5E7EB",
  tintBlue: "#EFF6FF",
  tintRed: "#FEF2F2",
} as const;

export const pen = (lineWidth: number, lineColor: string, lineStyle = "Solid"): Pen => ({
  lineWidth,
  lineStyle,
  lineColor,
});

export type FrameStylePatch = Pick<FrameElement, "box" | "mode" | "backcolor">;

// Looks used by the card templates
export const tint = (backcolor: string): FrameStylePatch => ({ box: undefined, mode: "Opaque", backcolor });
const lined = (box: Box, backcolor?: string): FrameStylePatch =>
  backcolor
    ? { box, mode: "Opaque", backcolor }
    : { box, mode: "Transparent", backcolor: "#FFFFFF" };

// ---------------------------------------------------------------------------
// Borders. The Frame panel edits lines only; fills are a separate feature.
// ---------------------------------------------------------------------------

export type BorderSide = "top" | "right" | "bottom" | "left";
export const BORDER_SIDES: BorderSide[] = ["top", "right", "bottom", "left"];

const SIDE_PEN_KEY = {
  top: "topPen",
  right: "rightPen",
  bottom: "bottomPen",
  left: "leftPen",
} as const satisfies Record<BorderSide, keyof Box>;

const DEFAULT_PEN: Pen = pen(1, FRAME_COLORS.navy);

const hasWidth = (p?: Pen | null): p is Pen => !!p && (p.lineWidth ?? 0) > 0;

// Box without any lines: pens and legacy border fields go, padding stays
export function withoutLines(box?: Box): Box {
  const next: Box = {};
  for (const [key, value] of Object.entries(box ?? {})) {
    if (key === "pen" || key.endsWith("Pen") || /order/.test(key)) continue;
    (next as Record<string, unknown>)[key] = value;
  }
  return next;
}

export const orUndefined = (box: Box): Box | undefined =>
  Object.keys(box).length > 0 ? box : undefined;

// The line actually drawn on a side, or null. A side pen inherits unset
// attributes from the shared pen (JasperReports' rule).
export function getSidePen(box: Box | undefined, side: BorderSide): Pen | null {
  const own = box?.[SIDE_PEN_KEY[side]] as Pen | undefined;
  const merged: Pen = { ...box?.pen, ...stripUndefined(own) };
  if (!hasWidth(merged)) return null;
  return {
    lineWidth: merged.lineWidth,
    lineStyle: merged.lineStyle || "Solid",
    lineColor: (merged.lineColor || "#000000").toUpperCase(),
  };
}

function stripUndefined(p?: Pen): Pen {
  return Object.fromEntries(Object.entries(p ?? {}).filter(([, v]) => v !== undefined)) as Pen;
}

export function getBorderSides(box?: Box): Record<BorderSide, boolean> {
  return Object.fromEntries(
    BORDER_SIDES.map((side) => [side, getSidePen(box, side) !== null]),
  ) as Record<BorderSide, boolean>;
}

const samePen = (a: Pen | null, b: Pen | null) =>
  a === b ||
  (!!a && !!b &&
    a.lineWidth === b.lineWidth &&
    a.lineStyle === b.lineStyle &&
    a.lineColor === b.lineColor);

// The pen shared by all four sides, null when there is no border at all,
// or "mixed" when the sides differ
export function getUniformPen(box?: Box): Pen | null | "mixed" {
  const pens = BORDER_SIDES.map((side) => getSidePen(box, side));
  return pens.every((p) => samePen(p, pens[0]!)) ? pens[0]! : "mixed";
}

// Pen to start from when a side is switched on
function seedPen(box?: Box): Pen {
  return BORDER_SIDES.map((s) => getSidePen(box, s)).find(hasWidth) ?? DEFAULT_PEN;
}

// Change one side: a partial pen edits it (switching it on if needed), null removes it.
// Unless all four sides match, each drawn side gets its own full pen and there is
// no shared pen, so a removed side can't inherit a line.
export function updateSide(box: Box | undefined, side: BorderSide, change: Partial<Pen> | null): Box | undefined {
  return writePens(
    box,
    BORDER_SIDES.map((s) => {
      const p = getSidePen(box, s);
      if (s !== side) return p;
      return change === null ? null : { ...(p ?? seedPen(box)), ...change };
    }),
  );
}

// Write one pen per side (null = side off). Four identical pens collapse into
// the shared pen, which is how JasperReports Studio writes a uniform border.
function writePens(box: Box | undefined, pens: (Pen | null)[]): Box | undefined {
  const next = withoutLines(box);
  const drawn = pens.filter(hasWidth);
  if (drawn.length === BORDER_SIDES.length && drawn.every((p) => samePen(p, drawn[0]!))) {
    next.pen = drawn[0];
  } else {
    BORDER_SIDES.forEach((side, i) => {
      const p = pens[i];
      if (hasWidth(p)) next[SIDE_PEN_KEY[side]] = p;
    });
  }
  return orUndefined(next);
}

// "All sides" checkbox: switch every side on (sides that were off start from an
// existing line) or remove the whole border
export function setAllSides(box: Box | undefined, on: boolean): Box | undefined {
  if (!on) return orUndefined(withoutLines(box));
  const seed = seedPen(box);
  return writePens(box, BORDER_SIDES.map((side) => getSidePen(box, side) ?? seed));
}

// "All sides" style/width/colour: change the sides that are on; sides that are
// off stay off
export function updateAllSides(box: Box | undefined, change: Partial<Pen>): Box | undefined {
  return writePens(
    box,
    BORDER_SIDES.map((side) => {
      const p = getSidePen(box, side);
      return p ? { ...p, ...change } : null;
    }),
  );
}

export type BorderPresetId =
  | "none"
  | "outline"
  | "hairline"
  | "light"
  | "softDashed"
  | "thick"
  | "doubleRule"
  | "topAccent"
  | "leftAccent"
  | "rightAccent"
  | "bottomAccent"
  | "underline";

export interface BorderPreset {
  id: BorderPresetId;
  labelKey: string;
  pens: () => Partial<Record<"pen" | (typeof SIDE_PEN_KEY)[BorderSide], Pen>>;
}

const preset = (id: BorderPresetId, pens: BorderPreset["pens"]): BorderPreset => ({
  id,
  labelKey: `framePresets.style.${id}`,
  pens,
});

// Quiet, print-friendly lines for formal reports
export const BORDER_PRESETS: BorderPreset[] = [
  preset("none", () => ({})),
  preset("outline", () => ({ pen: pen(1, FRAME_COLORS.navy) })),
  preset("hairline", () => ({ pen: pen(0.5, FRAME_COLORS.borderMuted) })),
  preset("light", () => ({ pen: pen(0.75, FRAME_COLORS.borderLight) })),
  preset("softDashed", () => ({ pen: pen(0.75, FRAME_COLORS.borderMuted, "Dashed") })),
  preset("thick", () => ({ pen: pen(2.5, FRAME_COLORS.navy) })),
  preset("doubleRule", () => ({ pen: pen(3, FRAME_COLORS.navy, "Double") })),
  preset("topAccent", () => ({ topPen: pen(3, FRAME_COLORS.accent) })),
  preset("leftAccent", () => ({ leftPen: pen(3, FRAME_COLORS.accent) })),
  preset("rightAccent", () => ({ rightPen: pen(3, FRAME_COLORS.accent) })),
  preset("bottomAccent", () => ({ bottomPen: pen(3, FRAME_COLORS.accent) })),
  preset("underline", () => ({ bottomPen: pen(1.5, FRAME_COLORS.accent) })),
];

// The presets offered in the panels (the Double rule hidden for now:
// SHOW_DOUBLE_LINES); a box that has one still shows it as chosen
export const OFFERED_BORDER_PRESETS: BorderPreset[] = BORDER_PRESETS.filter(
  (preset) => SHOW_DOUBLE_LINES || preset.id !== "doubleRule",
);

// Replace the border with a preset's lines, keeping any padding
export function applyBorderPreset(box: Box | undefined, id: BorderPresetId): Box | undefined {
  const preset = BORDER_PRESETS.find((p) => p.id === id) ?? BORDER_PRESETS[0]!;
  return orUndefined({ ...withoutLines(box), ...preset.pens() });
}

// The preset whose lines match the box exactly, for highlighting in the panel
export function getActiveBorderPreset(box?: Box): BorderPresetId | null {
  const match = BORDER_PRESETS.find((preset) =>
    BORDER_SIDES.every((side) => samePen(getSidePen(box, side), getSidePen(preset.pens(), side))),
  );
  return match?.id ?? null;
}

// ---------------------------------------------------------------------------
// Keeping children in place when a frame is resized
// ---------------------------------------------------------------------------

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// A box's item as the fitting reads it: its place and size, plus what decides
// how small it may get (a text's font and padding, a contents list's columns)
export interface FitChild extends Rect {
  type?: string;
  fontSize?: number;
  box?: Box;
  list?: ContentsListData;
}

type Axis = "x" | "y";
type AxisRule = "stretch" | "far" | "near";

// Smallest a picture, shape or other item is made by fitting
const MIN_PART_SIZE = 8;
// A text keeps at least one line: 1.45 × its size (what the PDF needs) …
const TEXT_LINE_FACTOR = 1.45;
// … and room for about two letters across
const TEXT_MIN_LETTERS = 2;

const sizeOn = (c: Rect, axis: Axis) => (axis === "x" ? c.width : c.height);
const posOn = (c: Rect, axis: Axis) => (axis === "x" ? c.x : c.y);

// One axis: children covering at least half the frame stretch with it, children
// closer to the far edge (right/bottom) move with that edge, the rest stay put
function axisRule(pos: number, size: number, total: number): AxisRule {
  if (size >= total * 0.5) return "stretch";
  return total - (pos + size) < pos ? "far" : "near";
}

// How small fitting may make an item on one axis, never more than it is now:
// a text one line of its font (and its padding), a contents list its columns
// and its rows, anything else MIN_PART_SIZE (a line 1)
function minPartSize(child: FitChild, axis: Axis): number {
  const size = sizeOn(child, axis);
  let min = MIN_PART_SIZE;
  if (child.type === "line") min = 1;
  else if (child.type === "contentsList" && child.list) {
    min = axis === "x" ? minContentsListWidth(child.list) : size;
  } else if (child.type === "textField") {
    const font = child.fontSize || 10;
    const pad = getElementBoxPadding(child.box);
    min =
      axis === "y"
        ? Math.ceil(font * TEXT_LINE_FACTOR) + pad.top + pad.bottom
        : Math.ceil(font * TEXT_MIN_LETTERS) + pad.left + pad.right;
  }
  return Math.min(size, min);
}

function fitAxis(child: FitChild, axis: Axis, oldTotal: number, newTotal: number): [number, number] {
  const pos = posOn(child, axis);
  const size = sizeOn(child, axis);
  const delta = newTotal - oldTotal;
  const rule = axisRule(pos, size, oldTotal);
  if (rule === "stretch") return [pos, Math.max(minPartSize(child, axis), Math.round(size + delta))];
  if (rule === "far") return [Math.max(0, Math.round(pos + delta)), size];
  return [pos, size];
}

// Positions for a frame's children after resizing the frame from `from` to `to`.
// Always computed from the positions at the start of the resize (or of the
// resizes before it, frameFitReference), so repeated calls during a drag don't
// accumulate rounding errors and making a box smaller, then larger again,
// gives its items back their own sizes.
export function fitChildrenToFrame(
  children: FitChild[],
  from: { width: number; height: number },
  to: { width: number; height: number },
): Rect[] {
  return children.map((c) => {
    const [x, width] = fitAxis(c, "x", from.width, to.width);
    const [y, height] = fitAxis(c, "y", from.height, to.height);
    return { x, y, width, height };
  });
}

// The smallest a box can be made on one axis while every item keeps at least
// its smallest size, stays inside, and items side by side don't run into each
// other (an item that stays put and one moving with the far edge). Never more
// than the box is now, so a box that is already tight doesn't jump.
function minimumOnAxis(children: FitChild[], axis: Axis, total: number): number {
  const other: Axis = axis === "x" ? "y" : "x";
  const rules = children.map((c) => axisRule(posOn(c, axis), sizeOn(c, axis), total));
  let min = MIN_PART_SIZE;
  children.forEach((c, i) => {
    const pos = posOn(c, axis);
    const size = sizeOn(c, axis);
    if (rules[i] === "stretch") min = Math.max(min, total - size + minPartSize(c, axis));
    else if (rules[i] === "far") min = Math.max(min, total - pos);
    else min = Math.max(min, pos + size);
  });
  // An item that stays put above (left of) one moving up with the far edge
  children.forEach((a, i) => {
    if (rules[i] !== "near") return;
    const aEnd = posOn(a, axis) + sizeOn(a, axis);
    children.forEach((b, j) => {
      if (i === j || rules[j] !== "far") return;
      const bStart = posOn(b, axis);
      const sideBySide =
        posOn(a, other) < posOn(b, other) + sizeOn(b, other) && posOn(b, other) < posOn(a, other) + sizeOn(a, other);
      if (sideBySide && aEnd <= bStart) min = Math.max(min, total - (bStart - aEnd));
    });
  });
  return Math.min(total, Math.ceil(min));
}

export function frameMinimumSize(children: FitChild[], from: { width: number; height: number }): { width: number; height: number } {
  return {
    width: minimumOnAxis(children, "x", from.width),
    height: minimumOnAxis(children, "y", from.height),
  };
}

// The layout a box's items were fitted from, kept between resizes: when the
// items are still exactly where the last fit put them, the next resize starts
// from that layout again, so shrinking a box in one drag and growing it in the
// next never squeezes its items for good. Items moved, resized, added or
// removed in between start a new layout. Kept by the box's uuid (an undo gives
// new objects, whose items then no longer match and start afresh).
interface FrameFitSession {
  from: { width: number; height: number };
  children: Rect[];
  result: Rect[];
}
const frameFitSessions = new Map<string, FrameFitSession>();
const frameFitSessionsByObject = new WeakMap<object, FrameFitSession>();

const sameRects = (a: Rect[], b: Rect[]) =>
  a.length === b.length &&
  a.every((r, i) => r.x === b[i]!.x && r.y === b[i]!.y && r.width === b[i]!.width && r.height === b[i]!.height);

const toRect = ({ x, y, width, height }: Rect): Rect => ({ x, y, width, height });

export interface FrameFitReference {
  from: { width: number; height: number };
  children: FitChild[];
}

// Where a resize of this box starts from (see FrameFitSession)
export function frameFitReference(frame: FrameElement): FrameFitReference {
  const items = (frame.elements ?? []) as FitChild[];
  const current = items.map(toRect);
  const session = (frame.uuid && frameFitSessions.get(frame.uuid)) || frameFitSessionsByObject.get(frame);
  if (session && sameRects(session.result, current)) {
    return {
      from: { ...session.from },
      children: items.map((item, i) => ({ ...item, ...session.children[i]! })),
    };
  }
  return { from: { width: frame.width, height: frame.height }, children: items.map((item) => ({ ...item })) };
}

// Fit a box's items to its new size from `reference` and remember the layout
// for the next resize
export function fitFrameContent(frame: FrameElement, reference: FrameFitReference = frameFitReference(frame)): void {
  const fitted = fitChildrenToFrame(reference.children, reference.from, { width: frame.width, height: frame.height });
  frame.elements?.forEach((child, i) => {
    const rect = fitted[i];
    if (rect) Object.assign(child, rect);
  });
  const session: FrameFitSession = { from: reference.from, children: reference.children.map(toRect), result: fitted };
  if (frame.uuid) frameFitSessions.set(frame.uuid, session);
  else frameFitSessionsByObject.set(frame, session);
}

// ---------------------------------------------------------------------------
// Templates: library items that create a styled frame with placeholder content
// ---------------------------------------------------------------------------

export const PAGE_BORDER_TYPE = "framePageBorder";

// Space a ready-made item (the Element Presets) keeps from the left and right
// edges of the printable page when added from the library, so its selection
// handles (10px outside it) stay on the page
export const PRESET_SIDE_INSET = 16;

// The page border: a frame in the Background band. Only one is allowed, since the
// band repeats on every page and a second border would lie on top of the first.
export function findPageBorder(
  bands: { type: string; elements?: { type: string }[] }[],
): { bandIndex: number; elementIndex: number } | null {
  for (let bandIndex = 0; bandIndex < bands.length; bandIndex++) {
    const band = bands[bandIndex]!;
    if (band.type !== "background") continue;
    const elementIndex = (band.elements ?? []).findIndex((e) => e.type === "frame");
    if (elementIndex !== -1) return { bandIndex, elementIndex };
  }
  return null;
}

// The page border left off the cover page (a cover with margins; a whole-sheet
// cover never has one): "false" on the border. It always prints on the contents
// pages, the normal pages and the last page.
export const PAGE_BORDER_COVER_PROPERTY = "com.cdp.pageBorder.cover";

export const borderOnCover = (element: { properties?: { name: string; value?: string }[] }): boolean =>
  !(element.properties ?? []).some((p) => p.name === PAGE_BORDER_COVER_PROPERTY && p.value === "false");

export function withBorderOnCover<T extends { properties?: { name: string; value: string }[] }>(element: T, on: boolean): T {
  const others = (element.properties ?? []).filter((p) => p.name !== PAGE_BORDER_COVER_PROPERTY);
  return { ...element, properties: on ? others : [...others, { name: PAGE_BORDER_COVER_PROPERTY, value: "false" }] };
}

export const FRAME_TEMPLATE_TYPES = [
  "frameKpiCard",
  "frameAlertBox",
  "frameTitledSection",
  "framePhotoCard",
  PAGE_BORDER_TYPE,
] as const;

export type FrameTemplateType = (typeof FRAME_TEMPLATE_TYPES)[number];

export function isFrameTemplateType(type: string): type is FrameTemplateType {
  return (FRAME_TEMPLATE_TYPES as readonly string[]).includes(type);
}

export interface FrameTemplateContext {
  // Printable width (page width minus left/right margins)
  availableWidth: number;
  // Printable height (page height minus top/bottom margins)
  availableHeight: number;
  // Translator for placeholder text
  t: (key: string, named?: Record<string, unknown>) => string;
  // Space kept clear at the sheet's edges by text and logos (a whole-sheet cover)
  inset?: number;
}

export interface TextOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  forecolor?: string;
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
  textAlignment?: "Left" | "Center" | "Right" | "Justified";
  verticalAlignment?: "Top" | "Middle" | "Bottom";
  backcolor?: string;
  leftPadding?: number;
  stretch?: boolean;
}

// JRXML string literal for a text field expression
const literal = (text: string) =>
  `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

// Items a ready-made box is built from (its label, number, photo...) carry this
// JRXML property, so they stay part of the box after export and re-import.
// Only these are kept inside the box; items the user drops in move freely.
export const BOX_PART_PROPERTY = "com.cdp.box.part";

const boxPartProperties = () => [{ name: BOX_PART_PROPERTY, value: "true" }];

export function isBoxPart(element: unknown): boolean {
  const properties = (element as { properties?: { name?: string }[] } | undefined)?.properties;
  return Array.isArray(properties) && properties.some((p) => p?.name === BOX_PART_PROPERTY);
}

// "Add to box": an item dropped into a box becomes one of its parts
export function markBoxPart(element: { properties?: { name?: string; value?: string }[] }): void {
  if (isBoxPart(element)) return;
  element.properties = [...(element.properties ?? []), ...boxPartProperties()];
}

// "Move out of box": the item becomes an ordinary element
export function releaseBoxPart(element: { properties?: { name?: string }[] }): void {
  if (!Array.isArray(element.properties)) return;
  element.properties = element.properties.filter((p) => p?.name !== BOX_PART_PROPERTY);
  if (element.properties.length === 0) delete element.properties;
}

export function text(options: TextOptions): DesignElement {
  const box: Box | undefined = options.leftPadding
    ? { leftPadding: options.leftPadding }
    : undefined;
  return createElement("textField", {
    uuid: crypto.randomUUID(),
    x: options.x,
    y: options.y,
    width: options.width,
    height: options.height,
    expression: literal(options.text),
    fontFamily: DEFAULT_REPORT_FONT,
    fontSize: options.fontSize,
    isBold: options.isBold ?? false,
    isItalic: options.isItalic ?? false,
    isUnderline: options.isUnderline ?? false,
    forecolor: options.forecolor ?? FRAME_COLORS.textDark,
    textAlignment: options.textAlignment ?? "Left",
    verticalAlignment: options.verticalAlignment ?? "Top",
    markup: "none",
    // Grows downward in the PDF when the text is longer than the box
    ...(options.stretch ? { textAdjust: "StretchHeight" } : {}),
    ...(options.backcolor
      ? { mode: "Opaque", backcolor: options.backcolor }
      : {}),
    ...(box ? { box } : {}),
    properties: boxPartProperties(),
  } as Partial<DesignElement>);
}

// Base settings of every box created from the library
const FRAME_DEFAULTS: FrameElement = {
  type: "frame",
  x: 0,
  y: 0,
  width: 200,
  height: 100,
  backcolor: "#FFFFFF",
  mode: "Transparent",
  elements: [],
  printWhenExpression: "",
  isIgnorePagination: false,
  isSplitAllowed: true,
  splitType: "Stretch",
  isRemoveLineWhenBlank: false,
  isPrintRepeatedValues: true,
};

export function frame(
  width: number,
  height: number,
  look: FrameStylePatch,
  elements: DesignElement[] = [],
): FrameElement {
  return {
    ...FRAME_DEFAULTS,
    width,
    height,
    elements,
    ...look,
  };
}

// KPI tile, e.g. "PROGRESS / 17.93% / Planned: 49.24%"
// A white card with a thin grey line and a blue top edge, the figure large and navy
// (wide enough for three across the page)
function kpiCard({ t }: FrameTemplateContext): FrameElement {
  const w = 170;
  const inner = w - 24;
  return frame(w, 80, lined({ pen: pen(0.75, FRAME_COLORS.cardLine), topPen: pen(3, FRAME_COLORS.reportBlue) }, "#FFFFFF"), [
    text({ x: 12, y: 10, width: inner, height: 12, fontSize: 8, isBold: true,
      forecolor: FRAME_COLORS.textMuted, text: t("framePresets.placeholder.kpiLabel") }),
    text({ x: 12, y: 23, width: inner, height: 32, fontSize: 22, isBold: true,
      forecolor: FRAME_COLORS.navy, text: t("framePresets.placeholder.kpiValue") }),
    text({ x: 12, y: 57, width: inner, height: 12, fontSize: 8,
      forecolor: FRAME_COLORS.textMuted, text: t("framePresets.placeholder.kpiCaption") }),
  ]);
}

// Highlighted notice, e.g. "⚠ SCHEDULE CRITICAL" with a short description
function alertBox({ t }: FrameTemplateContext): FrameElement {
// Light red with a red bar on the left, the same shape as the Info Box
  const w = 260;
  const inner = w - 28;
  return frame(w, 52, lined({ leftPen: pen(4, FRAME_COLORS.reportRed) }, FRAME_COLORS.tintRed), [
    text({ x: 14, y: 9, width: inner, height: 14, fontSize: 9, isBold: true,
      forecolor: FRAME_COLORS.reportRedDeep, text: t("framePresets.placeholder.alertTitle") }),
    text({ x: 14, y: 26, width: inner, height: 18, fontSize: 8.5, stretch: true,
      forecolor: FRAME_COLORS.textDark, text: t("framePresets.placeholder.alertBody") }),
  ]);
}

// Bordered block with a dark heading strip across the full printable width
function titledSection({ t, availableWidth }: FrameTemplateContext): FrameElement {
  const w = availableWidth;
  return frame(w, 120, lined({ pen: pen(0.75, FRAME_COLORS.borderLight) }, "#FFFFFF"), [
    text({ x: 0, y: 0, width: w, height: 22, fontSize: 9.5, isBold: true,
      forecolor: "#FFFFFF", backcolor: FRAME_COLORS.navy,
      verticalAlignment: "Middle", leftPadding: 10,
      text: t("framePresets.placeholder.sectionTitle") }),
    // A line to type over, so the box never looks like an empty frame
    text({ x: 10, y: 32, width: w - 20, height: 13, fontSize: 8.5, stretch: true,
      forecolor: FRAME_COLORS.textMuted, text: t("framePresets.placeholder.sectionBody") }),
  ]);
}

// Gallery card: photo area on top, caption underneath
// Photo area of the Photo Box: a normal image element (same settings as the
// Image tile), so uploading works the same, fitting the picture's proportions.
// "Blank" on error: an empty image source would otherwise stop the PDF.
export function photo(x: number, y: number, width: number, height: number): DesignElement {
  return createElement("image", {
    uuid: crypto.randomUUID(),
    x,
    y,
    width,
    height,
    imageExpression: "",
    onErrorType: "Blank",
    properties: boxPartProperties(),
  } as Partial<DesignElement>);
}

// Product-card layout, 137 x 140: the photo sits inside the border with an even
// margin all round, caption and date underneath
function photoCard({ t }: FrameTemplateContext): FrameElement {
  const w = 137;
  const pad = 8;
  const photoH = 90;
  const captionY = pad + photoH + 8;
  const metaY = captionY + 15;
  const h = metaY + 11 + pad;
  return frame(w, h, lined({ pen: pen(0.75, FRAME_COLORS.borderLight) }, "#FFFFFF"), [
    photo(pad, pad, w - 2 * pad, photoH),
    text({ x: pad, y: captionY, width: w - 2 * pad, height: 13, fontSize: 8, isBold: true,
      text: t("framePresets.placeholder.photoCaption") }),
    text({ x: pad, y: metaY, width: w - 2 * pad, height: 11, fontSize: 7,
      forecolor: FRAME_COLORS.textMuted, text: t("framePresets.placeholder.photoMeta") }),
  ]);
}

// Border around the whole printable area; lives in the Background band
function pageBorder({ availableWidth, availableHeight }: FrameTemplateContext): FrameElement {
  return frame(availableWidth, availableHeight, lined({ pen: { ...DEFAULT_PEN } }));
}

const TEMPLATE_BUILDERS: Record<
  FrameTemplateType,
  (ctx: FrameTemplateContext) => FrameElement
> = {
  frameKpiCard: kpiCard,
  frameAlertBox: alertBox,
  frameTitledSection: titledSection,
  framePhotoCard: photoCard,
  [PAGE_BORDER_TYPE]: pageBorder,
};

export function buildFrameTemplate(
  type: FrameTemplateType,
  ctx: FrameTemplateContext,
): FrameElement {
  return TEMPLATE_BUILDERS[type](ctx);
}

// ---------------------------------------------------------------------------
// Rounded corners
// ---------------------------------------------------------------------------
// A JasperReports frame border can't be rounded; only a rectangle has a radius,
// with one pen for all four sides. So a frame with `radius` is written as a frame
// holding marked rounded rectangles as its first children, and read back into a
// frame with a radius:
// - same line on all four sides: one rounded rectangle carrying that pen
// - any other border (e.g. a left accent): two stacked rounded rectangles, the
//   back one filled with the border colour, the front one filled with the inside
//   colour and inset by each side's width, so the border shows as a curved strip.
//   Drawn solid in one colour, over a filled inside.

export const ROUNDED_BORDER_PROPERTY = "com.jrxmldesigner.frame.roundedBorder";
// On the back shape of a layered border: the exact side pens
export const ROUNDED_BORDER_PENS_PROPERTY = "com.jrxmldesigner.frame.borderPens";

// Marker values on the rectangles
export const ROUNDED_MARKER = {
  outline: "true",
  layeredBack: "layered",
  // Front shape filled with the frame's own background
  layeredFrontFill: "inner-fill",
  // Front shape filled white because the frame has no background
  layeredFrontPlain: "inner",
} as const;

// Fill behind a frame with no background of its own (the paper)
export const PAPER_COLOR = "#FFFFFF";

export const hasRoundedCorners = (element: { radius?: number }): boolean =>
  (element.radius ?? 0) > 0;

// Whether a box draws the same line on all four sides (or none at all)
export const isUniformBorder = (box?: Box): boolean => getUniformPen(box) !== "mixed";

// The single line a rounded outline is drawn with, or null for no line
export function getRoundedBorderPen(box?: Box): Pen | null {
  return BORDER_SIDES.map((side) => getSidePen(box, side)).find(hasWidth) ?? null;
}

export interface LayeredBorder {
  color: string;
  widths: Record<BorderSide, number>;
}

// Border of a rounded frame that isn't the same on all sides: drawn solid in the
// colour of its first drawn side. Null when the frame isn't drawn that way.
export function getLayeredBorder(element: { radius?: number; box?: Box }): LayeredBorder | null {
  if (!hasRoundedCorners(element) || isUniformBorder(element.box)) return null;
  const pens = BORDER_SIDES.map((side) => getSidePen(element.box, side));
  const first = pens.find(hasWidth)!;
  return {
    color: first.lineColor ?? "#000000",
    widths: Object.fromEntries(
      BORDER_SIDES.map((side, i) => [side, pens[i]?.lineWidth ?? 0]),
    ) as Record<BorderSide, number>,
  };
}

// Side pens as text for a JRXML property value ("left=3,Solid,#7C5CF7;..."), so the
// exact widths survive a round trip (element positions in JRXML are whole numbers)
export function encodeSidePens(box?: Box): string {
  return BORDER_SIDES.flatMap((side) => {
    const p = getSidePen(box, side);
    return p ? [`${side}=${p.lineWidth},${p.lineStyle},${p.lineColor}`] : [];
  }).join(";");
}

export function decodeSidePens(text: string): Box {
  const box: Box = {};
  for (const part of text.split(";")) {
    const [side, values] = part.split("=");
    if (!side || !values || !(BORDER_SIDES as string[]).includes(side)) continue;
    const [width, lineStyle, lineColor] = values.split(",");
    const lineWidth = parseFloat(width ?? "");
    if (lineWidth > 0) {
      box[SIDE_PEN_KEY[side as BorderSide]] = { lineWidth, lineStyle: lineStyle || "Solid", lineColor: lineColor || "#000000" };
    }
  }
  return box;
}

// ---------------------------------------------------------------------------
// Keeping a box's items inside it
// ---------------------------------------------------------------------------
// A box's own parts (isBoxPart) are positioned from the box's top-left corner and
// can't leave it by dragging, resizing or nudging. "Move out of box" in the
// right-click menu takes one out on purpose.

type Size = { width: number; height: number };

// Moving: the item keeps its size and is pushed back inside
export function clampPositionInBox(item: Rect, box: Size): { x: number; y: number } {
  return {
    x: Math.round(Math.max(0, Math.min(item.x, box.width - item.width))),
    y: Math.round(Math.max(0, Math.min(item.y, box.height - item.height))),
  };
}

// Resizing: edges that go past the box are trimmed to it
export function clampRectInBox(item: Rect, box: Size): Rect {
  const x = Math.max(0, Math.min(item.x, box.width - 1));
  const y = Math.max(0, Math.min(item.y, box.height - 1));
  const right = Math.min(item.x + item.width, box.width);
  const bottom = Math.min(item.y + item.height, box.height);
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(1, Math.round(right - x)),
    height: Math.max(1, Math.round(bottom - y)),
  };
}

// Box photos uploaded with earlier versions were saved with "Retain shape"
// scaling (and sometimes a grey fill), which leaves empty space beside the
// picture. They are reset to a normal image, which fills its area. Only a box's
// own photos are touched: the panel offers no scaling option, so these settings
// can only have come from those versions.
export function resetBoxPhotos(bands: { elements?: any[] }[] | undefined): void {
  for (const band of bands ?? []) {
    for (const element of band.elements ?? []) {
      if (element?.type !== "frame") continue;
      for (const item of element.elements ?? []) {
        if (item?.type !== "image" || !isBoxPart(item)) continue;
        if (item.scaleType === "RetainShape") item.scaleType = "FillFrame";
        if (item.backcolor?.toUpperCase() === "#ECEEF2") {
          delete item.backcolor;
          item.mode = "Transparent";
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Box corner radius per corner
// ---------------------------------------------------------------------------
// The same radius on every corner is `radius`, drawn as a JasperReports rounded
// rectangle (see ROUNDED_BORDER_PROPERTY). Different corners are `cornerRadii`:
// shown on the canvas and stored in the JRXML as BOX_CORNER_RADIUS_PROPERTY
// (CSS order, "12 0 6 0") for the report server; JasperReports itself has only
// one radius per rectangle, so the box prints with square corners until the
// server reads it.

export const BOX_CORNER_RADIUS_PROPERTY = "com.cdp.box.cornerRadius";

type BoxCorners = { radius?: number; cornerRadii?: CornerRadii };

export function getBoxCornerRadii(box: BoxCorners): CornerRadii {
  if (box.cornerRadii) return { ...box.cornerRadii };
  const r = box.radius ?? 0;
  return { topLeft: r, topRight: r, bottomRight: r, bottomLeft: r };
}

export function setBoxCornerRadii(box: BoxCorners, radii: CornerRadii): void {
  const values = CORNER_NAMES.map((c) => Math.max(0, Math.round(radii[c] || 0)));
  delete box.cornerRadii;
  delete box.radius;
  if (values.every((v) => v === values[0])) {
    if (values[0]! > 0) box.radius = values[0];
  } else {
    box.cornerRadii = Object.fromEntries(CORNER_NAMES.map((c, i) => [c, values[i]])) as CornerRadii;
  }
}

// CSS border-radius for the canvas, or undefined for square corners
export function boxCornerRadiusCss(box: BoxCorners): string | undefined {
  const radii = getBoxCornerRadii(box);
  if (CORNER_NAMES.every((c) => radii[c] === 0)) return undefined;
  return CORNER_NAMES.map((c) => `${radii[c]}px`).join(" ");
}

export const encodeCornerRadii = (radii: CornerRadii): string =>
  CORNER_NAMES.map((c) => radii[c]).join(" ");

export function decodeCornerRadii(value: string): CornerRadii | null {
  const values = value.split(/\s+/).filter(Boolean).map((v) => Math.max(0, parseFloat(v) || 0));
  if (values.length !== 4) return null;
  return Object.fromEntries(CORNER_NAMES.map((c, i) => [c, values[i]])) as CornerRadii;
}
