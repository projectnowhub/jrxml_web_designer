import { DEFAULT_REPORT_FONT } from "../config/fonts.config";
// Designer constant definitions

// Zoom-related constants
export const ZOOM_CONSTANTS = {
  DEFAULT_ZOOM: 1,
  ZOOM_LEVELS: [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 2.75, 3.0, 4.0, 5.0],
  MIN_ZOOM: 0.1,
  MAX_ZOOM: 5,
  OPTIMAL_ZOOM_MARGIN: 0.92, // margin coefficient used when calculating the optimal zoom ratio
};

// Panel size constants
export const PANEL_CONSTANTS = {
  DEFAULT_BOTTOM_PANEL_HEIGHT: 320,
  // Side panels: dragged between min and max, and never wider than their share
  // of the window, so the canvas keeps room on small screens
  DEFAULT_PROPERTY_PANEL_WIDTH: 450,
  PROPERTY_PANEL_MIN_WIDTH: 450,
  PROPERTY_PANEL_MAX_WIDTH: 600,
  PROPERTY_PANEL_WINDOW_SHARE: 0.36,
  DEFAULT_LEFT_PANEL_WIDTH: 260, // default width of the left panel
  LEFT_PANEL_MIN_WIDTH: 200, // minimum width of the left panel (two tile columns)
  LEFT_PANEL_MAX_WIDTH: 480, // maximum width of the left panel
  LEFT_PANEL_WINDOW_SHARE: 0.3,
};

// Side panels opening / closing: the panel's content is revealed from its edge
// and the canvas glides to its new place (transforms only, no layout per frame)
export const PANEL_MOTION = {
  // Quick, and slowing down only briefly at the end (a long tail feels sluggish)
  duration: 220,
  easing: "cubic-bezier(0.25, 0.8, 0.25, 1)",
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Report property constants
export const REPORT_CONSTANTS = {
  DEFAULT_PAGE_WIDTH: 595, // A4 width (pixels)
  DEFAULT_PAGE_HEIGHT: 842, // A4 height (pixels)
  DEFAULT_MARGIN: 20,
  DEFAULT_FONT_SIZE: 12,
  MIN_ELEMENT_WIDTH: 20,
  MIN_ELEMENT_HEIGHT: 10,
  MIN_BAND_HEIGHT: 0,
  MAX_BAND_HEIGHT: 800,
};

// History constants

export const HISTORY_CONSTANTS = {
  MAX_HISTORY_SIZE: 50,
};

// Keyboard navigation constants
export const KEYBOARD_CONSTANTS = {
  ELEMENT_PASTE_OFFSET: 10,
  SECONDARY_AXIS_WEIGHT: 0.1,
};

// DOM operation constants
export const DOM_CONSTANTS = {
  CALCULATE_ZOOM_DELAY: 100, // delay before calculating the zoom ratio (milliseconds)
  SCROLL_BAR_WIDTH: 40, // estimated scrollbar width
};

// Border style constants
export const BORDER_CONSTANTS = {
  THIN: "Thin",
  MEDIUM: "Medium",
  THICK: "Thick",
  DASHED: "Dashed",
  DOTTED: "Dotted",
  DOUBLE: "Double",
  // Border width constants
  THIN_WIDTH: 1,
  MEDIUM_WIDTH: 2,
  THICK_WIDTH: 4,
};

// Text alignment constants
export const TEXT_ALIGN_CONSTANTS = {
  LEFT: "Left",
  CENTER: "Center",
  RIGHT: "Right",
  JUSTIFIED: "Justified",
};

// Vertical alignment constants
export const VERTICAL_ALIGN_CONSTANTS = {
  TOP: "Top",
  MIDDLE: "Middle",
  BOTTOM: "Bottom",
};

// Font constants
export const FONT_CONSTANTS = {
  DEFAULT_FONT_FAMILY: DEFAULT_REPORT_FONT,
  // Font size constants
  DEFAULT_SIZE: 12,
  MIN_SIZE: 8,
  MAX_SIZE: 72,
  HEADER_SIZE: 16,
  LABEL_SIZE: 14,
  SMALL_SIZE: 10,
  TINY_SIZE: 8,
};

// Element type constants
export const ELEMENT_TYPE_CONSTANTS = {
  TEXT_FIELD: "textField",
  IMAGE: "image",
  LINE: "line",
  RECTANGLE: "rectangle",
  ELLIPSE: "ellipse",
  FRAME: "frame",
};

// Element size constants
export const ELEMENT_CONSTANTS = {
  MIN_WIDTH: 20,
  MIN_HEIGHT: 10,
};

// Compact default sizes used when a new element is added to a band.
// Keeping new elements small avoids stretching them across the whole band.
export const ELEMENT_DEFAULT_SIZES: Record<
  string,
  { width: number; height: number }
> = {
  [ELEMENT_TYPE_CONSTANTS.TEXT_FIELD]: { width: 100, height: 20 },
  [ELEMENT_TYPE_CONSTANTS.IMAGE]: { width: 100, height: 100 },
  [ELEMENT_TYPE_CONSTANTS.LINE]: { width: 100, height: 2 },
  [ELEMENT_TYPE_CONSTANTS.RECTANGLE]: { width: 100, height: 60 },
  [ELEMENT_TYPE_CONSTANTS.ELLIPSE]: { width: 80, height: 60 },
  [ELEMENT_TYPE_CONSTANTS.FRAME]: { width: 200, height: 100 },
};

// Resolve the compact default size for an element type. When a band height is
// provided the height is clamped so a new element never overflows its band.
export function getDefaultElementSize(
  type: string,
  bandHeight?: number,
): { width: number; height: number } {
  const size = ELEMENT_DEFAULT_SIZES[type] || {
    width: UI_CONSTANTS.DEFAULT_ELEMENT_WIDTH,
    height: UI_CONSTANTS.DEFAULT_ELEMENT_HEIGHT,
  };

  const result = { ...size };
  if (
    typeof bandHeight === "number" &&
    bandHeight > 0 &&
    result.height > bandHeight
  ) {
    result.height = bandHeight;
  }

  return result;
}

// Band type constants
export const BAND_TYPE_CONSTANTS = {
  PAGE_HEADER: "pageHeader",
  COLUMN_HEADER: "columnHeader",
  DETAIL: "detail",
  COLUMN_FOOTER: "columnFooter",
  PAGE_FOOTER: "pageFooter",
  BACKGROUND: "background",
};

// Band default height constants
export const BAND_HEIGHT_CONSTANTS = {
  [BAND_TYPE_CONSTANTS.PAGE_HEADER]: 50,
  [BAND_TYPE_CONSTANTS.COLUMN_HEADER]: 30,
  [BAND_TYPE_CONSTANTS.DETAIL]: 100,
  [BAND_TYPE_CONSTANTS.COLUMN_FOOTER]: 30,
  [BAND_TYPE_CONSTANTS.PAGE_FOOTER]: 40,
  [BAND_TYPE_CONSTANTS.BACKGROUND]: 0,
};

// Band-related constants
export const BAND_CONSTANTS = {
  MIN_HEIGHT: 20,
  DEFAULT_ADDITIONAL_MARGIN: 10,
  DETAIL_ADDITIONAL_MARGIN: 15,
  SPACING: 0, // spacing between bands
};

// All configurable bands definition
export const ALL_CONFIGURABLE_BANDS = [
  {
    type: BAND_TYPE_CONSTANTS.PAGE_HEADER,
    name: "Page Header",
    defaultHeight: BAND_HEIGHT_CONSTANTS[BAND_TYPE_CONSTANTS.PAGE_HEADER] || 50,
  },
  {
    type: BAND_TYPE_CONSTANTS.COLUMN_HEADER,
    name: "Column Header",
    defaultHeight: BAND_HEIGHT_CONSTANTS[BAND_TYPE_CONSTANTS.COLUMN_HEADER] || 30,
  },
  {
    type: BAND_TYPE_CONSTANTS.DETAIL,
    name: "Detail",
    defaultHeight: BAND_HEIGHT_CONSTANTS[BAND_TYPE_CONSTANTS.DETAIL] || 100,
  },
  {
    type: BAND_TYPE_CONSTANTS.COLUMN_FOOTER,
    name: "Column Footer",
    defaultHeight: BAND_HEIGHT_CONSTANTS[BAND_TYPE_CONSTANTS.COLUMN_FOOTER] || 30,
  },
  {
    type: BAND_TYPE_CONSTANTS.PAGE_FOOTER,
    name: "Page Footer",
    defaultHeight: BAND_HEIGHT_CONSTANTS[BAND_TYPE_CONSTANTS.PAGE_FOOTER] || 40,
  },
  {
    type: BAND_TYPE_CONSTANTS.BACKGROUND,
    name: "Background",
    defaultHeight: BAND_HEIGHT_CONSTANTS[BAND_TYPE_CONSTANTS.BACKGROUND] || 0,
  },
];

// Developer default band configuration (default height, min, max in px)
export const DEVELOPER_DEFAULT_BAND_CONFIG: Record<
  string,
  { defaultHeight: number; min: number; max: number }
> = {
  [BAND_TYPE_CONSTANTS.PAGE_HEADER]: { defaultHeight: 50, min: 20, max: 70 },
  [BAND_TYPE_CONSTANTS.COLUMN_HEADER]: { defaultHeight: 30, min: 20, max: 70 },
  [BAND_TYPE_CONSTANTS.COLUMN_FOOTER]: { defaultHeight: 30, min: 20, max: 70 },
  [BAND_TYPE_CONSTANTS.PAGE_FOOTER]: { defaultHeight: 40, min: 20, max: 70 },
};

// Default band constraints (min and max heights in px)
export const DEFAULT_BAND_LIMITS: Record<string, { min: number; max: number }> =
  {
    [BAND_TYPE_CONSTANTS.PAGE_HEADER]: { min: 20, max: 70 },
    [BAND_TYPE_CONSTANTS.COLUMN_HEADER]: { min: 20, max: 70 },
    [BAND_TYPE_CONSTANTS.COLUMN_FOOTER]: { min: 20, max: 70 },
    [BAND_TYPE_CONSTANTS.PAGE_FOOTER]: { min: 20, max: 70 },
  };

// Storage key and loader for user-configured global default band config
export const GLOBAL_BAND_LIMITS_STORAGE_KEY = "jrxml_global_band_limits";
// Default Settings (paper, margins, font, page sections) and the header's
// Snap & grid switches, kept in this browser and saved with the user's account
// (stores/userSettings.ts)
export const REPORT_DEFAULTS_STORAGE_KEY = "designer.reportDefaults";
export const SNAP_SETTINGS_STORAGE_KEY = "designerSnapSettings";
// The user's saved table styles ("My styles"), kept with the Default Settings
// (utils/userTableStyles.ts)
export const TABLE_STYLES_STORAGE_KEY = "designer.tableStyles";
// The open template's working copy (utils/workingCopy.ts): one template only,
// dropped when another one is opened or the user signs out
export const WORKING_COPY_STORAGE_KEY = "designer.workingCopy";
// Written this long after the last change (a burst of changes is one write)
export const WORKING_COPY_WRITE_DELAY_MS = 600;
// Undo / redo steps kept in it at most (fewer when the browser's storage is full)
export const WORKING_COPY_MAX_STEPS = 30;
// The browser keys holding the user's Default Settings (cleared on sign-out:
// the next person's come from the server)
export const USER_SETTINGS_STORAGE_KEYS = [
  REPORT_DEFAULTS_STORAGE_KEY,
  GLOBAL_BAND_LIMITS_STORAGE_KEY,
  SNAP_SETTINGS_STORAGE_KEY,
  TABLE_STYLES_STORAGE_KEY,
] as const;
// The user's Default Settings are saved on the server this long after the last change
export const USER_SETTINGS_SAVE_DELAY_MS = 1000;
// The header's Snap & grid switches as the app comes (the developer default)
export const DEFAULT_SNAP_SETTINGS = { snapToGrid: true, snapToAlignment: true, showGrid: true } as const;

export function getEffectiveDefaultBandConfig(): Record<
  string,
  { defaultHeight: number; min: number; max: number }
> {
  const result: Record<string, { defaultHeight: number; min: number; max: number }> = {};
  for (const key of Object.keys(DEVELOPER_DEFAULT_BAND_CONFIG)) {
    const dev = DEVELOPER_DEFAULT_BAND_CONFIG[key];
    if (dev) {
      result[key] = { ...dev };
    }
  }

  try {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(GLOBAL_BAND_LIMITS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        for (const key of Object.keys(DEVELOPER_DEFAULT_BAND_CONFIG)) {
          const dev = DEVELOPER_DEFAULT_BAND_CONFIG[key];
          if (!dev) continue;
          const item = parsed?.[key];
          if (item) {
            result[key] = {
              defaultHeight:
                typeof item.defaultHeight === "number"
                  ? item.defaultHeight
                  : typeof item.height === "number"
                  ? item.height
                  : dev.defaultHeight,
              min: typeof item.min === "number" ? item.min : dev.min,
              max: typeof item.max === "number" ? item.max : dev.max,
            };
          }
        }
      }
    }
  } catch (e) {
    console.warn("Failed to load saved band limits from localStorage:", e);
  }
  return result;
}

export function getEffectiveDefaultBandLimits(): Record<
  string,
  { min: number; max: number }
> {
  const config = getEffectiveDefaultBandConfig();
  const limits: Record<string, { min: number; max: number }> = {};
  for (const key of Object.keys(config)) {
    const item = config[key];
    if (item) {
      limits[key] = { min: item.min, max: item.max };
    }
  }
  return limits;
}

// Ruler-related constants
export const RULER_CONSTANTS = {
  UNIT_SIZE: 5, // base unit, 5px
  MAJOR_TICK_INTERVAL: 25, // major tick interval, 25px
  LABEL_INTERVAL: 25, // label interval, 25px
};

// UI size constants
export const UI_CONSTANTS = {
  // Element size
  DEFAULT_ELEMENT_WIDTH: 100,
  DEFAULT_ELEMENT_HEIGHT: 30,
  MIN_ELEMENT_SIZE: 20,
  // Border width
  BORDER_THIN: 1,
  BORDER_MEDIUM: 2,
  BORDER_THICK: 4,
  // Panel size
  BOTTOM_PANEL_MIN_HEIGHT: 100,
  BOTTOM_PANEL_MAX_HEIGHT: 800,
  PROPERTY_PANEL_MIN_WIDTH: 200,
  PROPERTY_PANEL_MAX_WIDTH: 500,
  // Ruler size
  RULER_WIDTH: 40,
  RULER_HEIGHT: 40,
  RULER_LABEL_SIZE: 10,
  // Modal size
  MODAL_MAX_WIDTH: 800,
  MODAL_MAX_HEIGHT: 80,
  MODAL_PADDING: 20,
  // Button size
  BUTTON_SMALL_HEIGHT: 30,
  BUTTON_SMALL_WIDTH: 30,
  // Other UI sizes
  LINE_HEIGHT: 1,
  LINE_HEIGHT_PX: 20, // line height in pixels
  TAB_BUTTON_HEIGHT: 40,
  RESIZE_HANDLE_SIZE: 10,
  RESIZE_HANDLE_WIDTH: 4,
  BOX_SHADOW_OFFSET: 2,
  BOX_SHADOW_BLUR: 10,
  BORDER_RADIUS_SMALL: 4,
  BORDER_RADIUS_MEDIUM: 6,
  BORDER_RADIUS_LARGE: 8,
  // Grid size
  GRID_SIZE: 10,
  // Font size
  FONT_SIZE_DEFAULT: 14,
  FONT_SIZE_SMALL: 13,
  FONT_SIZE_TINY: 12,
  FONT_SIZE_MINI: 11,
  FONT_SIZE_MEDIUM: 15,
  FONT_SIZE_LABEL: 14,
  FONT_SIZE_HEADER: 16,
  // Spacing
  SMALL_MARGIN: 8,
  MEDIUM_MARGIN: 12,
  LARGE_MARGIN: 20,
  SMALL_GAP: 5,
  MEDIUM_GAP: 15,
  // Input field padding
  INPUT_PADDING_SMALL: "6px 12px",
  INPUT_PADDING_MEDIUM: "8px 16px",
  // Panel padding
  PANEL_PADDING: 16,
  // DOM operation delay
  DOM_RENDER_DELAY: 100,
  // Keyboard operation offset
  ELEMENT_PASTE_OFFSET: 10,
  SECONDARY_AXIS_WEIGHT: 0.1,
};

// The longest template name the header takes (letters); longer ones are cut with a warning
export const TEMPLATE_NAME_MAX_LENGTH = 30;
