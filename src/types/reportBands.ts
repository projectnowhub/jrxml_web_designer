// How a project list column's value is read from one row (PROJECT_LIST_COLUMNS
// in constants/reportBandConstants.ts): the region's attributes, the table's
// subDataset fields and how its cells print it (utils/table/templateRegions.ts,
// utils/jrxml/tableXml.ts).

// How a value is written: as text (none), a stored value's words, a date, HTML
// as plain text (a line per paragraph), an amount
export type BandValueFormat = "label" | "date" | "html" | "amount";

// One value read from the project record (or a list item)
export interface BandValueSource {
  // A property path ("projectManager.name"; "businessTypes[].name" joins a list)
  path?: string;
  // Several properties joined by `separator` (empty ones skipped)
  paths?: string[];
  separator?: string;
  format?: BandValueFormat;
  // format "label": stored value → words
  labels?: Record<string, string>;
  // format "date": a Java DateTimeFormatter pattern, English month names
  pattern?: string;
  // format "amount": digits after the point
  decimals?: number;
}
