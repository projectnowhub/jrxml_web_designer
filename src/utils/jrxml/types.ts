import type { FontSettings, HeadingNumbering, SavedContentsStyle } from "../../types";

export interface ReportProperties {
  name: string;
  pageWidth: number;
  pageHeight: number;
  leftMargin: number;
  rightMargin: number;
  topMargin: number;
  bottomMargin: number;
  language?: string;
  columnCount?: number;
  printOrder?: string;
  columnDirection?: string;
  orientation?: string;
  whenNoDataType?: string;
  sectionType?: string;
  columnWidth?: number;
  columnSpacing?: number;
  isTitleNewPage?: boolean;
  isSummaryNewPage?: boolean;
  isSummaryWithPageHeaderAndFooter?: boolean;
  isFloatColumnFooter?: boolean;
  isIgnorePagination?: boolean;
  query?: { language: string; text: string };
  pageCount?: number;
  // Cover and contents pages (utils/specialPages.ts, `com.cdp.specialPages`)
  coverPage?: boolean;
  contentsPages?: number;
  countSpecialPages?: boolean;
  // The cover uses the whole sheet (written with a 0 bottom margin, see specialPages.ts)
  fullPageCover?: boolean;
  // A last page (the <summary> band) and whether it uses the whole sheet
  lastPage?: boolean;
  fullPageLast?: boolean;
  // The ready-made design each special page has (utils/pageDesigns.ts)
  pageDesigns?: { cover?: string; contents?: string; last?: string };
  // How Section Headings number themselves (utils/headingSync.ts)
  headingNumbers?: HeadingNumbering;
  // Table of Contents looks the user saved (utils/contentsList.ts)
  contentsStyles?: SavedContentsStyle[];
  // Template Settings kept as report properties (jrxml/templateSettingsXml.ts):
  // the font new text starts with (`com.cdp.font`; a parsed one may lack its
  // name) and each header / footer section's limits (`com.cdp.sectionLimits`)
  defaultFont?: Partial<FontSettings>;
  bandLimits?: Record<string, { min: number; max: number }>;
}

export interface Field {
  name: string;
  class: string;
  uuid?: string;
  properties?: Record<string, string>;
}

export interface Parameter {
  name: string;
  class: string;
  uuid?: string;
  isForPrompting?: boolean;
  nested?: boolean;
  parameterDescription?: string;
  defaultValue?: string;
}

export interface SubDataset {
  name: string;
  fields: Field[];
  parameters: Parameter[];
  properties?: Record<string, string>;
  query?: { language: string; text: string };
}

export interface Variable {
  name: string;
  class: string;
  uuid?: string;
  calculationType?: string;
  incrementType?: string;
  incrementGroup?: string;
  calculationGroup?: string;
  resetType?: string;
  resetGroup?: string;
  isInitialized?: boolean;
  expression?: string;
  initialValueExpression?: string;
}

export interface ReportStyle {
  name: string;
  mode?: string;
  backcolor?: string;
  forecolor?: string;
  conditionExpression?: string;
  box?: any;
  textAlignment?: string;
  verticalAlignment?: string;
  fontFamily?: string;
  fontSize?: number;
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
  conditionalStyles?: ConditionalStyle[];
}

export interface ConditionalStyle {
  conditionExpression: string;
  properties: Partial<ReportStyle>;
}
