// Which environment this build is for, as the CDP app names it (its env.ts
// `appEnvironment`): the deploy workflow passes VITE_APP_ENV = dev / staging /
// production; a build on a developer's computer has none and is "local".

export const APP_ENVIRONMENT: string = import.meta.env.VITE_APP_ENV ?? "local";

// Developer tools (the bottom panel's JRXML Content and Report Bands tabs):
// on a developer's computer (npm run dev or a local build) and on the dev
// server, never on staging or production
export const SHOW_DEVELOPER_TOOLS: boolean =
  import.meta.env.DEV || APP_ENVIRONMENT === "local" || APP_ENVIRONMENT === "dev";

// The AI Assistant (the right panel's tab, a guide's "Or let the AI assistant
// do it", its shortcuts): hidden everywhere for now (2026-12-02: the first
// delivery shows only what the report server prints; was hidden on staging and
// production only, 2026-11-27). Its code stays: set it back to
// SHOW_DEVELOPER_TOOLS (or true) to bring it back
export const SHOW_AI_ASSISTANT: boolean = false;

// Hidden for now (2026-12-02), until the report server prints them from the
// template's Jmix report (the backend works on them next); their code stays,
// set a switch to true to bring it back:
// - the Image tile (pictures: their JRXML format isn't agreed yet), and the
//   cover / contents designs and Element Presets holding a picture
export const SHOW_IMAGE_ELEMENT: boolean = false;
// - charts: the Chart tile and Report Data's "chart from this table" button
//   (a table dropped where a table can't go no longer asks Table or Chart)
export const SHOW_CHARTS: boolean = false;
// - File → Open → "From my computer" (a .jrxml from the computer)
export const SHOW_OPEN_FROM_COMPUTER: boolean = false;
// - the Location element (its map is a picture): its tile and Report Data's
//   "Map and address"; the place's fields (Country, City…) stay as texts
export const SHOW_LOCATION: boolean = false;
// - user-defined fields (Jmix dynamic attributes, "+code"): Report Data's
//   "User-defined fields" and the tables' user-defined columns. The server's
//   report wizard can't load them (its entity tree has the entity's own
//   properties only) and refuses a save naming one, so they are never sent in
//   `regions` either (utils/table/templateRegions.ts)
export const SHOW_USER_DEFINED_FIELDS: boolean = false;
// - the Double line style (Style Settings' borders, lines and shape outlines,
//   the Double rule border preset, and the designs drawn with it)
export const SHOW_DOUBLE_LINES: boolean = false;
// - Corner Radius (Style Settings' corner card, a rectangle's corner field
//   and a picture's Shape card)
export const SHOW_CORNER_RADIUS: boolean = false;
// - the header's Download JRXML button (and its ☰ menu item; 2026-12-03, also
//   for developers: the bottom panel's JRXML Content tab still downloads)
export const SHOW_DOWNLOAD_JRXML: boolean = false;
// - the home layout's left sidebar (Templates / Activity) and the top bar's
//   ☰ button that folds it (2026-12-04: one page, nothing to navigate to)
export const SHOW_HOME_SIDEBAR: boolean = false;
