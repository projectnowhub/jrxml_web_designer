import { HEADING_NUMBERS_PROPERTY, parseHeadingNumbers } from "../headingSync";
import type { DesignElement, BandType, Band, ReportGroup, TableElement, CustomTableData, CustomTableElement, ContentsListData, ContentsListElement } from "@/types";
import { CONTENTS_LIST_PROPERTY, CONTENTS_STYLES_PROPERTY, parseContentsList, parseContentsStyles, syncContentsListSize } from "../contentsList";
import { CUSTOM_TABLE_PART_PROPERTY, CUSTOM_TABLE_PROPERTY, parseCustomTable, syncTableSize } from "../customTable";
import { TABLE_BINDING_PROPERTY, TABLE_DATASET_PROPERTY, parseBinding } from "../table/dataBinding";
import { CAPTION_PART_PROPERTY, CAPTION_PROPERTY, parseCaption } from "../table/tableCaption";
import { TABLE_HEADER_HEIGHT, TABLE_ROW_HEIGHT } from "../table/dataTable";
import { collectBoundTables } from "./tableXml";
import {
  BOX_CORNER_RADIUS_PROPERTY,
  decodeCornerRadii,
  decodeSidePens,
  orUndefined,
  ROUNDED_BORDER_PENS_PROPERTY,
  ROUNDED_BORDER_PROPERTY,
  ROUNDED_MARKER,
  withoutLines,
} from "../framePresets";
import { detectPagination } from "../paginationPresets";
import { restoreDateElement } from "../dateElement";
import { isOldProjectParameter, restoreProjectValue } from "../projectValue";
import { PROJECT_FIELD_PROPERTY } from "@/constants/reportCatalogConstants";
import {
  CONTENTS_PAGE_PROPERTY,
  parseSpecialPages,
  SPECIAL_PAGES_PROPERTY,
  unguardPrintWhen,
} from "../specialPages";
import { CHART_BINDING_PROPERTY, parseChartBinding } from "../chart/chartTypes";
import { isWatermark } from "../watermark/watermarkElement";
import { SAVED_TABLE_STYLES_PROPERTY } from "../table/tableThemes";
import { BARCODE_TYPE_IDS, BARCODE_VALUES_PROPERTY, parseBarcodeValues } from "../barcode/barcodeTypes";
import { joinSplitReferences } from "./javaString";
import {
  SECTION_LIMITS_PROPERTY,
  TEMPLATE_FONT_PROPERTY,
  parseSectionLimits,
  parseTemplateFont,
} from "./templateSettingsXml";
import type {
  ReportProperties,
  Field,
  Parameter,
  SubDataset,
  Variable,
} from "./types";

export function parseJRXMLContent(jrxmlContent: string): {
  properties: ReportProperties;
  bands: Band[];
  fields: Field[];
  parameters: Parameter[];
  datasets: SubDataset[];
  variables: Variable[];
  groups: ReportGroup[];
  reportProperties: Array<{ name: string; value: string }>;
} {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(jrxmlContent, "text/xml");

  // Use the root element directly as the jasperReport element, without strictly validating tagName, since the parser may add a namespace prefix
  const jasperReportElem = xmlDoc.documentElement;
  if (!jasperReportElem) {
    throw new Error("Invalid JRXML: Missing root element");
  }

  // Parse the main report's query string - only look at direct children
  let query: { language: string; text: string } | undefined;
  let queryStringElem = null;

  // 1. First look for a queryString among the direct children (without namespace)
  for (const child of Array.from(jasperReportElem.children)) {
    if (child.tagName === "queryString") {
      queryStringElem = child;
      break;
    }
  }

  // 2. If not found, try looking for a namespaced direct child
  if (!queryStringElem) {
    // Try using getElementsByTagNameNS to find a direct child
    const nsChildren = jasperReportElem.getElementsByTagNameNS(
      "http://jasperreports.sourceforge.net/jasperreports",
      "queryString",
    );
    if (nsChildren.length > 0) {
      // Ensure it's a direct child
      for (let i = 0; i < nsChildren.length; i++) {
        const child = nsChildren[i];
        if (child) {
          const parent = child.parentNode;
          if (parent === jasperReportElem) {
            queryStringElem = child;
            break;
          }
        }
      }
    }
  }

  // 3. If still not found, try matching a direct child by localName
  if (!queryStringElem) {
    queryStringElem =
      Array.from(jasperReportElem.children).find(
        (child) => child.localName === "queryString",
      ) || null;
  }
  if (queryStringElem) {
    const language = queryStringElem.getAttribute("language") || "sql";
    const text = queryStringElem.textContent?.trim() || "";
    query = { language, text };
  }

  const properties: ReportProperties = {
    name: jasperReportElem.getAttribute("name") || "Unnamed Report",
    pageWidth: parseInt(jasperReportElem.getAttribute("pageWidth") || "595"),
    pageHeight: parseInt(jasperReportElem.getAttribute("pageHeight") || "842"),
    leftMargin: parseInt(jasperReportElem.getAttribute("leftMargin") || "20"),
    rightMargin: parseInt(jasperReportElem.getAttribute("rightMargin") || "20"),
    topMargin: parseInt(jasperReportElem.getAttribute("topMargin") || "30"),
    bottomMargin: parseInt(
      jasperReportElem.getAttribute("bottomMargin") || "30",
    ),
    language: jasperReportElem.getAttribute("language") || "java",
    columnCount: parseInt(jasperReportElem.getAttribute("columnCount") || "1"),
    printOrder: jasperReportElem.getAttribute("printOrder") || "Vertical",
    columnDirection: jasperReportElem.getAttribute("columnDirection") || "LTR",
    // "Portrait" / "Landscape" in the file, "portrait" / "landscape" in the designer
    orientation: jasperReportElem.getAttribute("orientation")?.toLowerCase() === "landscape" ? "landscape" : "portrait",
    whenNoDataType:
      jasperReportElem.getAttribute("whenNoDataType") || "AllSectionsNoDetail",
    sectionType: jasperReportElem.getAttribute("sectionType") || "Band",
    columnWidth: parseInt(
      jasperReportElem.getAttribute("columnWidth") || "555",
    ),
    columnSpacing: parseInt(
      jasperReportElem.getAttribute("columnSpacing") || "0",
    ),
    isTitleNewPage: jasperReportElem.getAttribute("isTitleNewPage") === "true",
    isSummaryNewPage:
      jasperReportElem.getAttribute("isSummaryNewPage") === "true",
    isSummaryWithPageHeaderAndFooter:
      jasperReportElem.getAttribute("isSummaryWithPageHeaderAndFooter") ===
      "true",
    isFloatColumnFooter:
      jasperReportElem.getAttribute("isFloatColumnFooter") === "true",
    isIgnorePagination:
      jasperReportElem.getAttribute("isIgnorePagination") === "true",
    query,
  };

  const fields: Field[] = [];
  // Only collect field elements that are direct children of the root element, excluding fields inside datasets
  Array.from(jasperReportElem.children).forEach((child) => {
    if (child.tagName === "field" || child.localName === "field") {
      const name = child.getAttribute("name");
      const className = child.getAttribute("class") || "java.lang.String";
      if (name) {
        const field: Field = { name, class: className };
        // Extract the UUID (if present)
        const uuid = child.getAttribute("uuid");
        if (uuid) field.uuid = uuid;
        // Extract properties (if present)
        const properties: Record<string, string> = {};
        const propertyElems = child.querySelectorAll("property");
        propertyElems.forEach((propElem) => {
          const propName = propElem.getAttribute("name");
          const propValue = propElem.getAttribute("value");
          if (propName && propValue) {
            properties[propName] = propValue;
          }
        });
        if (Object.keys(properties).length > 0) {
          field.properties = properties;
        }
        // The project attributes linked details read are written again from the links
        if (!(PROJECT_FIELD_PROPERTY in properties)) fields.push(field);
      }
    }
  });

  const parameters: Parameter[] = [];
  // Only collect parameter elements that are direct children of the root element, excluding parameters inside datasets
  Array.from(jasperReportElem.children).forEach((child) => {
    if (child.tagName === "parameter" || child.localName === "parameter") {
      const name = child.getAttribute("name");
      const className = child.getAttribute("class") || "java.lang.String";
      // Linked project details are fields now (PROJECT_FIELD_PROPERTY); the
      // designer's own cdp_* parameters are never kept
      if (name && !isOldProjectParameter(name)) {
        const param: Parameter = { name, class: className };
        // Extract the UUID (if present)
        const uuid = child.getAttribute("uuid");
        if (uuid) param.uuid = uuid;
        // Extract isForPrompting (if present; defaults to true)
        if (child.hasAttribute("isForPrompting")) {
          param.isForPrompting =
            child.getAttribute("isForPrompting") === "true";
        }
        // Extract nested (if present; defaults to false)
        if (child.hasAttribute("nested")) {
          param.nested = child.getAttribute("nested") === "true";
        }
        // Extract parameterDescription (if present)
        const descElem = child.querySelector("parameterDescription");
        if (descElem && descElem.textContent) {
          param.parameterDescription = descElem.textContent.trim();
        }
        const defaultValueExpr = child.querySelector("defaultValueExpression");
        if (defaultValueExpr && defaultValueExpr.textContent) {
          param.defaultValue = defaultValueExpr.textContent.trim();
        }
        parameters.push(param);
      }
    }
  });

  const bands: Band[] = [];
  // Cover and contents pages (utils/specialPages.ts): their elements join the
  // Detail band as pages 0, 1… once every band is read
  const coverElements: DesignElement[] = [];
  const contentsPageElements: DesignElement[][] = [];
  const titleBand = findBandElement(xmlDoc, "title");
  if (titleBand) {
    coverElements.push(...parseBandElements(titleBand).filter((el) => el.type !== "break"));
    properties.coverPage = true;
  }
  // The last page: the summary band (also from other tools), after the Detail pages
  const summaryBand = findBandElement(xmlDoc, "summary");
  const lastElements = summaryBand ? parseBandElements(summaryBand).filter((el) => el.type !== "break") : null;

  const bandTypes = [
    "background",
    "pageHeader",
    "columnHeader",
    "detail",
    "columnFooter",
    "pageFooter",
    "lastPageFooter",
    "noData",
  ];

  bandTypes.forEach((type) => {
    // Find the band container element, accounting for namespaces
    let bandContainer = xmlDoc.querySelector(`${type}`);
    if (!bandContainer) {
      // Try getElementsByTagNameNS, converting undefined to null
      bandContainer =
        xmlDoc.getElementsByTagNameNS(
          "http://jasperreports.sourceforge.net/jasperreports",
          type,
        )[0] || null;
    }
    if (!bandContainer) {
      // Try matching all elements by localName, converting undefined to null
      const allElements = xmlDoc.getElementsByTagName("*");
      bandContainer =
        Array.from(allElements).find((element) => element.localName === type) ||
        null;
    }
    if (!bandContainer) return;

    // Find the band element, accounting for namespaces
    let bandElem = bandContainer.querySelector("band");
    if (!bandElem) {
      // Try getElementsByTagNameNS, converting undefined to null
      bandElem =
        bandContainer.getElementsByTagNameNS(
          "http://jasperreports.sourceforge.net/jasperreports",
          "band",
        )[0] || null;
    }
    if (!bandElem) {
      // Try matching by localName, converting undefined to null
      const containerChildren = Array.from(bandContainer.children);
      bandElem =
        containerChildren.find(
          (child) => child.localName === "band" || child.tagName === "band",
        ) || null;
    }
    if (!bandElem) return;

    if (type === "detail") {
      const containerChildren = Array.from(bandContainer.children);
      const bandElems = containerChildren.filter(
        (child) => child.localName === "band" || child.tagName === "band",
      );
      if (bandElems.length > 1) {
        const allDetailElements: DesignElement[] = [];
        let firstHeight = 100;
        let splitTypeVal: string | undefined;

        bandElems.forEach((bElem, pIdx) => {
          const h = parseInt(bElem.getAttribute("height") || "100");
          if (pIdx === 0) {
            firstHeight = h;
            splitTypeVal = bElem.getAttribute("splitType") || undefined;
          }
          const pageElems = parseBandElements(bElem);
          pageElems.forEach((el) => {
            // Each <band> is a designer page; its breaks aren't elements
            if (el.type === "break") {
              return;
            }
            (el as any).pageIndex = pIdx;
            allDetailElements.push(el);
          });
        });

        properties.pageCount = bandElems.length;
        const detailBand: any = {
          type: "detail",
          height: firstHeight,
          elements: allDetailElements,
          splitType: splitTypeVal || "Stretch",
        };
        bands.push(detailBand);
        return;
      }
    }

    const height = parseInt(bandElem.getAttribute("height") || "0");
    let elements = parseBandElements(bandElem);

    // Background: the contents pages' frames become pages; the other items
    // lose the rule that kept them off the special pages
    if (type === "background") {
      Array.from(bandElem.children).forEach((child) => {
        const n = contentsPageOf(child);
        if (n) contentsPageElements[n - 1] = parseBandElements(child);
      });
      elements = elements
        .filter((el) => !el.properties?.some((p: any) => p.name === CONTENTS_PAGE_PROPERTY))
        .map((el) => {
          // A watermark's pages come from its setup when it is written
          if (isWatermark(el)) {
            delete el.printWhenExpression;
            return el;
          }
          const own = unguardPrintWhen(el.printWhenExpression);
          if (own !== el.printWhenExpression) el.printWhenExpression = own;
          return el;
        });
    }

    // If detail has a single band with page breaks, split elements across pages
    if (
      type === "detail" &&
      elements.some(
        (el) => el.type === "break" && (el as any).breakType === "Page",
      )
    ) {
      const breaks = elements
        .filter((el) => el.type === "break" && (el as any).breakType === "Page")
        .sort((a, b) => a.y - b.y);

      elements.forEach((el) => {
        if (el.type === "break" && (el as any).breakType === "Page") return;
        const pageIdx = breaks.filter((brk) => el.y >= brk.y).length;
        (el as any).pageIndex = pageIdx;
      });
      properties.pageCount = breaks.length + 1;
    }

    // Breaks only mark page starts (used above); they aren't elements
    const band: any = {
      type: type as BandType,
      height,
      elements: elements.filter((el) => el.type !== "break"),
    };

    if (bandElem.hasAttribute("splitType")) {
      band.splitType = bandElem.getAttribute("splitType");
    } else if (bandElem.hasAttribute("isSplitAllowed")) {
      const isSplitAllowed = bandElem.getAttribute("isSplitAllowed") === "true";
      band.splitType = isSplitAllowed ? "Stretch" : "Prevent";
    }

    bands.push(band);
  });

  // The special pages at the front: cover (page 0), contents pages, then the
  // Detail pages (their first bands hold the contents pages' places)
  const special = parseSpecialPages(
    Array.from(jasperReportElem.children)
      .find((c) => c.localName === "property" && c.getAttribute("name") === SPECIAL_PAGES_PROPERTY)
      ?.getAttribute("value"),
  );
  const contentsCount = Math.max(special.contentsPages ?? 0, contentsPageElements.length);
  // How Section Headings number themselves
  const headingNumbers = parseHeadingNumbers(
    Array.from(jasperReportElem.children)
      .find((c) => c.localName === "property" && c.getAttribute("name") === HEADING_NUMBERS_PROPERTY)
      ?.getAttribute("value"),
  );
  if (headingNumbers) properties.headingNumbers = headingNumbers;
  // Table of Contents looks the user saved
  const contentsStyles = parseContentsStyles(
    Array.from(jasperReportElem.children)
      .find((c) => c.localName === "property" && c.getAttribute("name") === CONTENTS_STYLES_PROPERTY)
      ?.getAttribute("value"),
  );
  if (contentsStyles) properties.contentsStyles = contentsStyles;
  if (special.countSpecialPages === false) properties.countSpecialPages = false;
  if (special.pageDesigns) properties.pageDesigns = special.pageDesigns;
  // A whole-sheet cover or last page: the real bottom margin is back, the
  // page footer loses the space that stood in for it, the page's elements
  // count from the sheet's corner
  const sheetCover = !!special.fullPageCover && !!properties.coverPage;
  const sheetLast = !!special.fullPageLast && lastElements !== null;
  if (sheetCover || sheetLast) {
    const extra = Math.max(0, special.bottomMargin ?? 0);
    properties.bottomMargin = extra;
    for (const band of bands) {
      if (["pageFooter", "lastPageFooter"].includes(band.type)) band.height = Math.max(0, band.height - extra);
    }
    const emptyFooter = bands.findIndex((b) => b.type === "pageFooter" && b.height === 0 && !b.elements.length);
    if (emptyFooter !== -1) bands.splice(emptyFooter, 1);
  }
  // Their written positions start in the margins (negative), which the
  // element reader would turn into 0: read them from the band
  const fromSheetCorner = (bandElem: Element | null, elements: DesignElement[]) => {
    const written = new Map<string, { x: number; y: number }>();
    for (const child of Array.from(bandElem?.children ?? [])) {
      const re = findChildElement(child, "reportElement");
      const uuid = re?.getAttribute("uuid");
      if (re && uuid) written.set(uuid, { x: parseInt(re.getAttribute("x") || "0"), y: parseInt(re.getAttribute("y") || "0") });
    }
    for (const el of elements) {
      const pos = (el.uuid && written.get(el.uuid)) || { x: el.x, y: el.y };
      el.x = pos.x + (properties.leftMargin || 0);
      el.y = pos.y + (properties.topMargin || 0);
    }
  };
  if (sheetCover) {
    properties.fullPageCover = true;
    fromSheetCorner(titleBand, coverElements);
  }
  if (sheetLast) {
    properties.fullPageLast = true;
    fromSheetCorner(summaryBand, lastElements!);
  }
  if (properties.coverPage || contentsCount) {
    const coverOffset = properties.coverPage ? 1 : 0;
    if (contentsCount) properties.contentsPages = contentsCount;
    let detail = bands.find((b) => b.type === "detail");
    if (!detail) {
      detail = { type: "detail" as BandType, height: 100, elements: [] };
      bands.push(detail);
    }
    for (const el of detail.elements) el.pageIndex = (el.pageIndex ?? 0) + coverOffset;
    for (const el of coverElements) el.pageIndex = 0;
    contentsPageElements.forEach((pageElements, i) =>
      (pageElements ?? []).forEach((el) => (el.pageIndex = coverOffset + i)),
    );
    detail.elements = [
      ...coverElements,
      ...contentsPageElements.flatMap((pageElements) => pageElements ?? []),
      ...detail.elements,
    ];
    properties.pageCount = Math.max(
      coverOffset + contentsCount + 1,
      coverOffset + (properties.pageCount ?? 1),
    );
  }
  // The last page after every other page
  if (lastElements !== null) {
    let detail = bands.find((b) => b.type === "detail");
    if (!detail) {
      detail = { type: "detail" as BandType, height: 100, elements: [] };
      bands.push(detail);
    }
    const lastIndex = Math.max(
      properties.pageCount ?? 1,
      ...detail.elements.map((el) => (el.pageIndex ?? 0) + 1),
      (properties.coverPage ? 1 : 0) + (properties.contentsPages ?? 0) + 1,
    );
    for (const el of lastElements) el.pageIndex = lastIndex;
    detail.elements.push(...lastElements);
    properties.lastPage = true;
    properties.pageCount = lastIndex + 1;
  }

  // Parse sub-datasets. A data table's own dataset is rebuilt from the
  // table's setup when the report is written, so it isn't kept here (named
  // after its Jmix band and marked with TABLE_DATASET_PROPERTY; older ones
  // carry the table's dataset name)
  const tableDatasetNames = new Set(
    collectBoundTables(bands).map((table) => table.binding.datasetName),
  );
  const datasets: SubDataset[] = [];
  Array.from(jasperReportElem.children).forEach((child) => {
    if (child.tagName === "subDataset" || child.localName === "subDataset") {
      const dataset = parseSubDataset(child);
      const isTableDataset = tableDatasetNames.has(dataset.name) || !!dataset.properties?.[TABLE_DATASET_PROPERTY];
      if (!isTableDataset) datasets.push(dataset);
    }
  });

  // Parse report variables
  const variables: Variable[] = [];
  Array.from(jasperReportElem.children).forEach((child) => {
    if (child.tagName === "variable" || child.localName === "variable") {
      const name = child.getAttribute("name");
      const className = child.getAttribute("class") || "java.lang.String";
      if (name) {
        const variable: Variable = { name, class: className };
        // Extract the UUID (if present)
        const uuid = child.getAttribute("uuid");
        if (uuid) variable.uuid = uuid;
        const calcType = child.getAttribute("calculation");
        if (calcType) variable.calculationType = calcType;
        // Extract incrementType (if present; defaults to "None")
        if (child.hasAttribute("incrementType")) {
          variable.incrementType =
            child.getAttribute("incrementType") || "None";
        }
        // Extract incrementGroup (if present)
        if (child.hasAttribute("incrementGroup")) {
          variable.incrementGroup =
            child.getAttribute("incrementGroup") || undefined;
        }
        // Extract calculationGroup (if present)
        if (child.hasAttribute("calculationGroup")) {
          variable.calculationGroup =
            child.getAttribute("calculationGroup") || undefined;
        }
        const resetType = child.getAttribute("resetType");
        if (resetType) variable.resetType = resetType;
        const resetGroup = child.getAttribute("resetGroup");
        if (resetGroup) variable.resetGroup = resetGroup;
        // Extract isInitialized (if present; defaults to false)
        if (child.hasAttribute("isInitialized")) {
          variable.isInitialized =
            child.getAttribute("isInitialized") === "true";
        }
        const exprElem = child.querySelector("variableExpression");
        if (exprElem && exprElem.textContent)
          variable.expression = exprElem.textContent.trim();
        const initExprElem = child.querySelector("initialValueExpression");
        if (initExprElem && initExprElem.textContent)
          variable.initialValueExpression = initExprElem.textContent.trim();
        variables.push(variable);
      }
    }
  });

  // Parse report groups
  const groups: ReportGroup[] = [];
  Array.from(jasperReportElem.children).forEach((child) => {
    if (child.tagName === "group" || child.localName === "group") {
      const name = child.getAttribute("name");
      if (!name) return;

      const group: ReportGroup = {
        name,
        expression: "",
      };

      // Extract the UUID (if present)
      const uuid = child.getAttribute("uuid");
      if (uuid) group.uuid = uuid;

      // Parse the group expression
      const groupExpression = child.querySelector("groupExpression");
      if (groupExpression && groupExpression.textContent) {
        group.expression = groupExpression.textContent.trim();
      }

      // Parse group attributes
      if (child.hasAttribute("isStartNewPage")) {
        group.isStartNewPage = child.getAttribute("isStartNewPage") === "true";
      }
      // Extract isStartNewColumn (if present; defaults to false)
      if (child.hasAttribute("isStartNewColumn")) {
        group.isStartNewColumn =
          child.getAttribute("isStartNewColumn") === "true";
      }
      if (child.hasAttribute("isRepeatHeader")) {
        group.isRepeatHeader = child.getAttribute("isRepeatHeader") === "true";
      }
      // Extract isReprintHeaderOnEachPage (if present; defaults to false)
      if (child.hasAttribute("isReprintHeaderOnEachPage")) {
        group.isReprintHeaderOnEachPage =
          child.getAttribute("isReprintHeaderOnEachPage") === "true";
      }
      if (child.hasAttribute("isResetPageNumber")) {
        group.isResetPageNumber =
          child.getAttribute("isResetPageNumber") === "true";
      }
      // Extract isHideColumnHeader (if present; defaults to false)
      if (child.hasAttribute("isHideColumnHeader")) {
        group.isHideColumnHeader =
          child.getAttribute("isHideColumnHeader") === "true";
      }
      // Extract isKeepTogether (if present; defaults to false)
      if (child.hasAttribute("isKeepTogether")) {
        group.isKeepTogether = child.getAttribute("isKeepTogether") === "true";
      }
      // Extract isKeepFooterTogether (if present; defaults to false)
      if (child.hasAttribute("isKeepFooterTogether")) {
        group.isKeepFooterTogether =
          child.getAttribute("isKeepFooterTogether") === "true";
      }
      // Extract minHeightToStartNewPage (if present; defaults to 0)
      if (child.hasAttribute("minHeightToStartNewPage")) {
        group.minHeightToStartNewPage = parseInt(
          child.getAttribute("minHeightToStartNewPage") || "0",
        );
      }

      // Parse the group header (groupHeader)
      const groupHeaderElem = child.querySelector("groupHeader");
      if (groupHeaderElem) {
        const headerBandElem = groupHeaderElem.querySelector("band");
        if (headerBandElem) {
          const height = parseInt(headerBandElem.getAttribute("height") || "0");
          const elements = parseBandElements(headerBandElem);
          group.header = {
            type: "detail" as BandType,
            height,
            elements,
          };
        }
      }

      // Parse the group footer (groupFooter)
      const groupFooterElem = child.querySelector("groupFooter");
      if (groupFooterElem) {
        const footerBandElem = groupFooterElem.querySelector("band");
        if (footerBandElem) {
          const height = parseInt(footerBandElem.getAttribute("height") || "0");
          const elements = parseBandElements(footerBandElem);
          group.footer = {
            type: "detail" as BandType,
            height,
            elements,
          };
        }
      }

      groups.push(group);
    }
  });

  // Parse report-level <property> elements
  const reportProperties: Array<{ name: string; value: string }> = [];
  Array.from(jasperReportElem.children).forEach((child) => {
    if (child.tagName === "property" || child.localName === "property") {
      const propName = child.getAttribute("name");
      const propValue = child.getAttribute("value");
      if (propName && propValue) {
        reportProperties.push({ name: propName, value: propValue });
      }
    }
  });

  // The font new text starts with and the sections' limits (Template Settings)
  const templateFont = parseTemplateFont(reportProperties.find((p) => p.name === TEMPLATE_FONT_PROPERTY)?.value);
  if (templateFont) properties.defaultFont = templateFont;
  const sectionLimits = parseSectionLimits(reportProperties.find((p) => p.name === SECTION_LIMITS_PROPERTY)?.value);
  if (sectionLimits) properties.bandLimits = sectionLimits;

  return {
    properties,
    bands,
    fields,
    parameters,
    datasets,
    variables,
    groups,
    // Report styles are not kept: tables rebuild theirs from their own look;
    // saved table styles are the user's (Default Settings), an older
    // template's list is dropped
    reportProperties: reportProperties.filter(
      (p) =>
        p.name !== SAVED_TABLE_STYLES_PROPERTY &&
        p.name !== SPECIAL_PAGES_PROPERTY &&
        p.name !== HEADING_NUMBERS_PROPERTY &&
        p.name !== CONTENTS_STYLES_PROPERTY &&
        p.name !== TEMPLATE_FONT_PROPERTY &&
        p.name !== SECTION_LIMITS_PROPERTY,
    ),
  };
}

// Parse a sub-dataset element
function parseSubDataset(subDatasetElem: Element): SubDataset {
  const name = subDatasetElem.getAttribute("name") || "UnnamedDataset";

  // Parse dataset properties
  const properties: Record<string, string> = {};
  Array.from(subDatasetElem.children).forEach((child) => {
    if (child.tagName === "property" || child.localName === "property") {
      const propertyName = child.getAttribute("name");
      const propertyValue = child.getAttribute("value");
      if (propertyName && propertyValue) {
        properties[propertyName] = propertyValue;
      }
    }
  });

  // Parse the query string - only look at direct children
  let query: { language: string; text: string } | undefined;
  let queryStringElem = null;

  // 1. First look for a queryString among the direct children (without namespace)
  for (const child of Array.from(subDatasetElem.children)) {
    if (child.tagName === "queryString") {
      queryStringElem = child;
      break;
    }
  }

  // 2. If not found, try looking for a namespaced direct child
  if (!queryStringElem) {
    // Try using getElementsByTagNameNS to find a direct child
    const nsChildren = subDatasetElem.getElementsByTagNameNS(
      "http://jasperreports.sourceforge.net/jasperreports",
      "queryString",
    );
    if (nsChildren.length > 0) {
      // Ensure it's a direct child
      for (let i = 0; i < nsChildren.length; i++) {
        const child = nsChildren[i];
        if (child) {
          const parent = child.parentNode;
          if (parent === subDatasetElem) {
            queryStringElem = child;
            break;
          }
        }
      }
    }
  }

  // 3. If still not found, try matching a direct child by localName
  if (!queryStringElem) {
    queryStringElem =
      Array.from(subDatasetElem.children).find(
        (child) => child.localName === "queryString",
      ) || null;
  }
  if (queryStringElem) {
    const language = queryStringElem.getAttribute("language") || "sql";
    const text = queryStringElem.textContent?.trim() || "";
    query = { language, text };
  }

  // Parse the fields inside the dataset
  const fields: Field[] = [];
  Array.from(subDatasetElem.children).forEach((child) => {
    if (child.tagName === "field" || child.localName === "field") {
      const fieldName = child.getAttribute("name");
      const className = child.getAttribute("class") || "java.lang.String";
      if (fieldName) {
        // Parse field properties
        const fieldProperties: Record<string, string> = {};
        Array.from(child.children).forEach((fieldChild) => {
          if (
            fieldChild.tagName === "property" ||
            fieldChild.localName === "property"
          ) {
            const propName = fieldChild.getAttribute("name");
            const propValue = fieldChild.getAttribute("value");
            if (propName && propValue) {
              fieldProperties[propName] = propValue;
            }
          }
        });

        fields.push({
          name: fieldName,
          class: className,
          properties: fieldProperties,
        });
      }
    }
  });

  // Parse the parameters inside the dataset
  const parameters: Parameter[] = [];
  Array.from(subDatasetElem.children).forEach((child) => {
    if (child.tagName === "parameter" || child.localName === "parameter") {
      const paramName = child.getAttribute("name");
      const className = child.getAttribute("class") || "java.lang.String";
      if (paramName) {
        const param: Parameter = { name: paramName, class: className };
        const defaultValueExpr = child.querySelector("defaultValueExpression");
        if (defaultValueExpr && defaultValueExpr.textContent) {
          param.defaultValue = defaultValueExpr.textContent.trim();
        }
        parameters.push(param);
      }
    }
  });

  return { name, fields, parameters, properties, query };
}

function parseBandElements(bandElem: Element): any[] {
  const elements: any[] = [];
  // Static text is read as a Text element; a page break only marks where the
  // next designer page starts (see parseBands) and is never kept as an element
  const validElementTypes = [
    "staticText",
    "textField",
    "image",
    "line",
    "rectangle",
    "ellipse",
    "break",
    "frame",
  ];

  // Iterate direct children rather than using querySelectorAll (avoids recursively finding nested elements)
  // This also preserves the elements' Z-order (stacking order)
  Array.from(bandElem.children).forEach((child) => {
    const elementType = child.localName || child.tagName;

    if (elementType === "frame" && isEmptyTableFrame(child)) {
      const table = parseEmptyTable(child);
      if (table) elements.push(table);
    } else if (elementType === "frame" && readContentsList(child)) {
      elements.push(parseContentsListFrame(child));
    } else if (elementType === "frame" && readCustomTable(child)) {
      elements.push(parseCustomTableFrame(child));
    } else if (elementType === "frame" && isCustomTablePart(child)) {
      // A row of a custom table: the table is rebuilt from its first frame
    } else if (elementType === "textField" && isTableCaptionPart(child)) {
      // A table's title: rebuilt from the table's own setup
    } else if (validElementTypes.includes(elementType)) {
      const parsedElement = parseElement(child, elementType);
      if (parsedElement) {
        elements.push(parsedElement);
      }
    } else if (elementType === "componentElement") {
      // Handle component elements, notably tables
      const parsedComponent = parseComponentElement(child);
      if (parsedComponent) {
        elements.push(parsedComponent);
      }
    }
  });

  return elements;
}

// Parse a component element, mainly used for tables
function parseComponentElement(componentElem: Element): any {
  const reportElement = componentElem.querySelector("reportElement");
  if (!reportElement) return null;

  // Find the table element - supports table elements with or without a namespace
  let tableElem = null;

  // 1. First look at direct children
  for (const child of Array.from(componentElem.children)) {
    if (
      child.tagName === "jr:table" ||
      child.localName === "table" ||
      child.tagName === "table"
    ) {
      tableElem = child;
      break;
    }
  }

  // 2. If not found, try using querySelector
  if (!tableElem) {
    tableElem = componentElem.querySelector("table");
  }

  // 3. If still not found, try searching all descendant elements
  if (!tableElem) {
    const allDescendants = componentElem.getElementsByTagName("*");
    for (const descendant of Array.from(allDescendants)) {
      if (
        descendant.tagName === "jr:table" ||
        descendant.localName === "table" ||
        descendant.tagName === "table"
      ) {
        tableElem = descendant;
        break;
      }
    }
  }

  if (tableElem) {
    return parseDataTable(tableElem, reportElement);
  }

  // Find a barcode4j element - supports with or without a namespace prefix
  const barcodeTypes = BARCODE_TYPE_IDS;

  for (const child of Array.from(componentElem.children)) {
    const childLocalName = child.localName || child.tagName;
    // Check whether this is a barcode4j element (with or without a namespace prefix)
    for (const barcodeType of barcodeTypes) {
      if (
        childLocalName === barcodeType ||
        child.tagName === `c:${barcodeType}`
      ) {
        // Parse the barcode element
        const codeExprElem = directChildren(child, "codeExpression")[0] ?? child.querySelector("codeExpression");
        const codeExpression = codeExprElem
          ? codeExprElem.textContent?.trim() || ""
          : "";

        const orientation = child.getAttribute("orientation");
        let rotation: "None" | "Left" | "Right" | "UpsideDown" = "None";
        // JasperReports' barcode orientation: 90 = left, 270 = right
        if (orientation === "90" || orientation === "left") rotation = "Left";
        else if (orientation === "180" || orientation === "down") rotation = "UpsideDown";
        else if (orientation === "270" || orientation === "right") rotation = "Right";

        // Values typed for the other types
        const keptValues = Array.from(reportElement.children).find(
          (c) => c.localName === "property" && c.getAttribute("name") === BARCODE_VALUES_PROPERTY,
        );
        const valuesByType = parseBarcodeValues(keptValues?.getAttribute("value"));
        // Its other properties (e.g. being part of a box)
        const others = Array.from(reportElement.children)
          .filter((c) => c.localName === "property" && c !== keptValues && c.getAttribute("name"))
          .map((c) => ({ name: c.getAttribute("name")!, value: c.getAttribute("value") ?? "" }));

        return {
          ...(valuesByType ? { valuesByType } : {}),
          ...(others.length ? { properties: others } : {}),
          type: "barcode",
          uuid: reportElement.getAttribute("uuid") || crypto.randomUUID(),
          x: parseInt(reportElement.getAttribute("x") || "0"),
          y: parseInt(reportElement.getAttribute("y") || "0"),
          width: parseInt(reportElement.getAttribute("width") || "100"),
          height: parseInt(reportElement.getAttribute("height") || "30"),
          barcodeType: barcodeType,
          codeExpression: codeExpression,
          rotation: rotation,
          printWhenExpression: "",
        };
      }
    }
  }

  return null;
}

// Helper function: find a direct child element by name, accounting for namespaces
function directChildren(parent: Element, localName: string): Element[] {
  return Array.from(parent.children).filter((c) => (c.localName || c.tagName) === localName);
}

// Position and size every element shares
function readBounds(reportElement: Element) {
  return {
    uuid: reportElement.getAttribute("uuid") || crypto.randomUUID(),
    x: parseInt(reportElement.getAttribute("x") || "0"),
    y: parseInt(reportElement.getAttribute("y") || "0"),
    width: parseInt(reportElement.getAttribute("width") || "100"),
    height: parseInt(reportElement.getAttribute("height") || "40"),
  };
}

// A table's title setup, on the table's reportElement (absent: no title)
function readCaption(reportElement: Element | null | undefined) {
  const property = reportElement
    ? Array.from(reportElement.children).find(
        (c) => c.localName === "property" && c.getAttribute("name") === CAPTION_PROPERTY,
      )
    : undefined;
  const caption = property ? parseCaption(property.getAttribute("value")) : undefined;
  return caption ? { caption } : {};
}

// The text field a table's title is written as (marked with its table's id)
function isTableCaptionPart(field: Element): boolean {
  const reportElement = findChildElement(field, "reportElement");
  return !!reportElement && Array.from(reportElement.children).some(
    (c) => c.localName === "property" && c.getAttribute("name") === CAPTION_PART_PROPERTY,
  );
}

function readTableBinding(reportElement: Element) {
  const property = Array.from(reportElement.children).find(
    (c) => c.localName === "property" && c.getAttribute("name") === TABLE_BINDING_PROPERTY,
  );
  return property ? parseBinding(property.getAttribute("value")) : null;
}

// A data table: everything comes from its saved setup. Tables made elsewhere
// (no setup) become empty tables at the same place, ready for data.
function parseDataTable(tableElem: Element, reportElement: Element): TableElement {
  const binding = readTableBinding(reportElement);
  const firstColumn = Array.from(tableElem.children).find((c) => c.localName === "column");
  const cellHeight = (name: string) => {
    const cell = firstColumn
      ? Array.from(firstColumn.children).find((c) => c.localName === name)
      : undefined;
    const h = parseInt(cell?.getAttribute("height") || "");
    return Number.isNaN(h) ? undefined : h;
  };
  return {
    type: "table",
    ...readBounds(reportElement),
    ...(binding ? { binding } : {}),
    ...readCaption(reportElement),
    headerHeight: cellHeight("columnHeader") ?? TABLE_HEADER_HEIGHT,
    rowHeight: cellHeight("detailCell") ?? TABLE_ROW_HEIGHT,
  } as TableElement;
}

// An empty table is written as a marked, empty frame
function isEmptyTableFrame(frame: Element): boolean {
  const reportElement = findChildElement(frame, "reportElement");
  return !!reportElement && Array.from(reportElement.children).some(
    (c) => c.localName === "property" && c.getAttribute("name") === TABLE_BINDING_PROPERTY,
  );
}

function parseEmptyTable(frame: Element): TableElement | null {
  const reportElement = findChildElement(frame, "reportElement");
  if (!reportElement) return null;
  const bounds = readBounds(reportElement);
  return {
    type: "table",
    ...bounds,
    ...readCaption(reportElement),
    headerHeight: TABLE_HEADER_HEIGHT,
    rowHeight: TABLE_ROW_HEIGHT,
  } as TableElement;
}

// A custom table is a frame carrying its setup in CUSTOM_TABLE_PROPERTY: it is
// rebuilt from that alone (its rows and cells are written from the setup)
function readCustomTable(frame: Element): CustomTableData | null {
  const reportElement = findChildElement(frame, "reportElement");
  const property = reportElement
    ? Array.from(reportElement.children).find(
        (c) => c.localName === "property" && c.getAttribute("name") === CUSTOM_TABLE_PROPERTY,
      )
    : undefined;
  return property ? parseCustomTable(property.getAttribute("value")) : null;
}

// A contents list: a frame carrying its setup; rebuilt from that alone
function readContentsList(frame: Element): ContentsListData | null {
  const reportElement = findChildElement(frame, "reportElement");
  const property = reportElement
    ? Array.from(reportElement.children).find(
        (c) => c.localName === "property" && c.getAttribute("name") === CONTENTS_LIST_PROPERTY,
      )
    : undefined;
  return property ? parseContentsList(property.getAttribute("value")) : null;
}

function parseContentsListFrame(frame: Element): ContentsListElement {
  const reportElement = findChildElement(frame, "reportElement")!;
  const element: ContentsListElement = {
    type: "contentsList",
    ...readBounds(reportElement),
    list: readContentsList(frame)!,
  };
  // Its other properties (e.g. being part of a box)
  const others = Array.from(reportElement.children)
    .filter((c) => c.localName === "property" && c.getAttribute("name") !== CONTENTS_LIST_PROPERTY)
    .map((c) => ({ name: c.getAttribute("name") ?? "", value: c.getAttribute("value") ?? "" }))
    .filter((p) => p.name);
  if (others.length) element.properties = others;
  syncContentsListSize(element);
  return element;
}

function isCustomTablePart(frame: Element): boolean {
  const reportElement = findChildElement(frame, "reportElement");
  return !!reportElement && Array.from(reportElement.children).some(
    (c) => c.localName === "property" && c.getAttribute("name") === CUSTOM_TABLE_PART_PROPERTY,
  );
}

function parseCustomTableFrame(frame: Element): CustomTableElement {
  const reportElement = findChildElement(frame, "reportElement")!;
  const element: CustomTableElement = {
    type: "customTable",
    ...readBounds(reportElement),
    table: readCustomTable(frame)!,
    ...readCaption(reportElement),
  };
  syncTableSize(element);
  return element;
}

// The <band> of a section (e.g. "title"), or null
function findBandElement(xmlDoc: Document, section: string): Element | null {
  const container = Array.from(xmlDoc.documentElement.children).find((c) => c.localName === section);
  return container ? findChildElement(container, "band") : null;
}

// A background frame holding a contents page: its number (1, 2…), else 0
function contentsPageOf(frame: Element): number {
  if (frame.localName !== "frame") return 0;
  const reportElement = findChildElement(frame, "reportElement");
  const property = reportElement
    ? Array.from(reportElement.children).find(
        (c) => c.localName === "property" && c.getAttribute("name") === CONTENTS_PAGE_PROPERTY,
      )
    : undefined;
  const n = parseInt(property?.getAttribute("value") ?? "", 10);
  return Number.isInteger(n) && n > 0 && n <= 50 ? n : 0;
}

function findChildElement(parent: Element, localName: string): Element | null {
  return (
    Array.from(parent.children).find(
      (child) => child.localName === localName || child.tagName === localName,
    ) || null
  );
}

function parseElement(element: Element, type: string): any {
  // Find reportElement, accounting for namespaces
  const reportElement = findChildElement(element, "reportElement");
  if (!reportElement) return null;

  // "break" is read only so the band can split pages at it (it is not kept)
  const validElementTypes = [
    "staticText",
    "textField",
    "image",
    "line",
    "rectangle",
    "ellipse",
    "break",
    "frame",
    "table",
  ];
  const elementType = validElementTypes.includes(type as any)
    ? (type as any)
    : undefined;
  if (!elementType) return null;

  const result: Partial<DesignElement> = {
    uuid: reportElement.getAttribute("uuid") || crypto.randomUUID(), // Read the UUID; auto-generate one if it doesn't exist
    type: elementType,
    x: Math.max(0, parseInt(reportElement.getAttribute("x") || "0")),
    y: Math.max(0, parseInt(reportElement.getAttribute("y") || "0")),
    width: Math.max(
      1,
      Math.abs(parseInt(reportElement.getAttribute("width") || "100")),
    ),
    height: Math.max(
      1,
      Math.abs(parseInt(reportElement.getAttribute("height") || "30")),
    ),
  };

  if (reportElement.hasAttribute("forecolor")) {
    result.forecolor = reportElement.getAttribute("forecolor") || undefined;
  }

  if (reportElement.hasAttribute("backcolor")) {
    result.backcolor = reportElement.getAttribute("backcolor") || undefined;
  }

  const mode = reportElement.getAttribute("mode");
  if (mode) {
    result.mode = mode as "Opaque" | "Transparent";
  }

  // Find the box element, accounting for namespaces
  const boxElement = findChildElement(element, "box");
  if (boxElement) {
    result.box = parseBoxElement(boxElement);

    // Copy the border attributes to the element's root level, so the table UI can display them correctly
    const box = result.box;
    if (box) {
      const resultAny = result as any;
      if (box.pen) {
        resultAny.borderWidth = box.pen.lineWidth;
        resultAny.borderStyle = box.pen.lineStyle;
        resultAny.borderColor = box.pen.lineColor;
      }

      // Handle the per-side border attributes
      if (box.topPen) {
        resultAny.topBorderWidth = box.topPen.lineWidth;
        resultAny.topBorderStyle = box.topPen.lineStyle;
        resultAny.topBorderColor = box.topPen.lineColor;
      }
      if (box.leftPen) {
        resultAny.leftBorderWidth = box.leftPen.lineWidth;
        resultAny.leftBorderStyle = box.leftPen.lineStyle;
        resultAny.leftBorderColor = box.leftPen.lineColor;
      }
      if (box.bottomPen) {
        resultAny.bottomBorderWidth = box.bottomPen.lineWidth;
        resultAny.bottomBorderStyle = box.bottomPen.lineStyle;
        resultAny.bottomBorderColor = box.bottomPen.lineColor;
      }
      if (box.rightPen) {
        resultAny.rightBorderWidth = box.rightPen.lineWidth;
        resultAny.rightBorderStyle = box.rightPen.lineStyle;
        resultAny.rightBorderColor = box.rightPen.lineColor;
      }
    }
  }

  // Read the printWhenExpression (a reportElement child; older files may use an
  // attribute) and the style attribute
  const printWhenElem = findChildElement(reportElement, "printWhenExpression");
  if (printWhenElem) {
    (result as any).printWhenExpression =
      printWhenElem.textContent?.trim() || undefined;
  } else if (reportElement.hasAttribute("printWhenExpression")) {
    (result as any).printWhenExpression =
      reportElement.getAttribute("printWhenExpression") || undefined;
  }
  if (reportElement.hasAttribute("isPrintRepeatedValues")) {
    (result as any).isPrintRepeatedValues =
      reportElement.getAttribute("isPrintRepeatedValues") !== "false";
  }
  if (reportElement.hasAttribute("isRemoveLineWhenBlank")) {
    (result as any).isRemoveLineWhenBlank =
      reportElement.getAttribute("isRemoveLineWhenBlank") === "true";
  }
  if (reportElement.hasAttribute("isResetPageNumber")) {
    (result as any).isResetPageNumber =
      reportElement.getAttribute("isResetPageNumber") === "true";
  }
  if (reportElement.hasAttribute("isResetPageOverflow")) {
    (result as any).isResetPageOverflow =
      reportElement.getAttribute("isResetPageOverflow") === "true";
  }

  // Parse the newly added common attributes
  if (reportElement.hasAttribute("key")) {
    (result as any).key = reportElement.getAttribute("key") || undefined;
  }
  if (reportElement.hasAttribute("positionType")) {
    (result as any).positionType =
      reportElement.getAttribute("positionType") || undefined;
  }
  if (reportElement.hasAttribute("stretchType")) {
    (result as any).stretchType =
      reportElement.getAttribute("stretchType") || undefined;
  }

  // Parse styleExpression
  const styleExprElem = findChildElement(element, "styleExpression");
  if (styleExprElem) {
    (result as any).styleExpression = styleExprElem.textContent?.trim() || "";
  }

  // Parse property elements
  const propertyElems = reportElement.querySelectorAll("property");
  if (propertyElems.length > 0) {
    const properties: Array<{ name: string; value: string }> = [];
    propertyElems.forEach((prop) => {
      const name = prop.getAttribute("name");
      const value = prop.getAttribute("value");
      if (name) {
        properties.push({ name, value: value || "" });
      }
    });
    if (properties.length > 0) {
      (result as any).properties = properties;
    }
  }

  // Parse propertyExpression elements
  const propExprElems = reportElement.querySelectorAll("propertyExpression");
  if (propExprElems.length > 0) {
    const propertyExpressions: Array<{
      name: string;
      valueExpression: string;
    }> = [];
    propExprElems.forEach((prop) => {
      const name = prop.getAttribute("name");
      const valueExpression = prop.textContent?.trim() || "";
      if (name) {
        propertyExpressions.push({ name, valueExpression });
      }
    });
    if (propertyExpressions.length > 0) {
      (result as any).propertyExpressions = propertyExpressions;
    }
  }

  switch (type) {
    case "staticText":
      parseStaticTextElement(element, result);
      staticTextToTextField(result);
      break;
    case "textField":
      parseTextFieldElement(element, result);
      // A page number written by another tool becomes a page number here too
      // A date's expression is rebuilt from its setup
      // A linked project detail's expression is rebuilt from its link
      if (!restoreDateElement(result as any) && !restoreProjectValue(result as any)) detectPagination(result as any);
      break;
    case "image":
      // A chart is written as an image carrying its setup
      if (!restoreChart(result)) parseImageElement(element, result);
      break;
    case "line":
      parseLineElement(element, result);
      break;
    case "rectangle":
      parseRectangleElement(element, result);
      break;
    case "ellipse":
      parseEllipseElement(element, result);
      break;
    case "break":
      (result as any).breakType = element.getAttribute("type") || "Page";
      break;
    case "frame":
      parseFrameElement(element, result);
      break;
  }

  if (elementType === "rectangle" && element.hasAttribute("radius")) {
    (result as any).radius = parseInt(element.getAttribute("radius") || "0");
  }

  if (elementType === "frame") {
    restoreRoundedFrameBorder(result);
    restoreBoxCornerRadii(result);
  }

  return result;
}

// Different corner radii are stored as a frame property; move them back to the model
function restoreBoxCornerRadii(frame: any): void {
  const property = frame.properties?.find((p: any) => p.name === BOX_CORNER_RADIUS_PROPERTY);
  if (!property) return;
  frame.properties = frame.properties.filter((p: any) => p !== property);
  if (frame.properties.length === 0) delete frame.properties;
  const radii = decodeCornerRadii(property.value || "");
  if (radii) frame.cornerRadii = radii;
}

// A frame with rounded corners is written as a frame whose first children are
// marked rounded rectangles; turn them back into a frame with a radius
function restoreRoundedFrameBorder(frame: any): void {
  const markerOf = (el: any): string | undefined =>
    el?.type === "rectangle"
      ? el.properties?.find((p: any) => p.name === ROUNDED_BORDER_PROPERTY)?.value
      : undefined;
  const first = frame.elements?.[0];
  const marker = markerOf(first);
  if (!marker) return;

  const box = withoutLines(frame.box);
  let fill: any = null;

  if (marker === ROUNDED_MARKER.layeredBack) {
    // Back shape (border colour) + front shape (inside)
    const front = frame.elements[1];
    const frontMarker = markerOf(front);
    const pens =
      first.properties.find((p: any) => p.name === ROUNDED_BORDER_PENS_PROPERTY)?.value ?? "";
    Object.assign(box, decodeSidePens(pens));
    frame.elements.splice(0, frontMarker ? 2 : 1);
    if (frontMarker === ROUNDED_MARKER.layeredFrontFill) fill = front;
  } else {
    // One rounded rectangle carrying the pen and fill
    frame.elements.shift();
    if ((first.pen?.lineWidth ?? 0) > 0) {
      box.pen = {
        lineWidth: first.pen.lineWidth,
        lineStyle: first.pen.lineStyle || "Solid",
        lineColor: first.pen.lineColor || "#000000",
      };
    }
    fill = first;
  }

  if (frame.elements.length === 0) delete frame.elements;
  frame.radius = first.radius;
  frame.box = orUndefined(box);
  if (fill?.mode === "Opaque" && fill.backcolor) {
    frame.mode = "Opaque";
    frame.backcolor = fill.backcolor;
  }
}

function parseBoxElement(boxElement: Element): any {
  const box = {} as any;

  if (boxElement.hasAttribute("padding")) {
    box.padding = parseInt(boxElement.getAttribute("padding") || "0");
  }

  if (boxElement.hasAttribute("topPadding")) {
    box.topPadding = parseInt(boxElement.getAttribute("topPadding") || "0");
  }
  if (boxElement.hasAttribute("leftPadding")) {
    box.leftPadding = parseInt(boxElement.getAttribute("leftPadding") || "0");
  }
  if (boxElement.hasAttribute("bottomPadding")) {
    box.bottomPadding = parseInt(
      boxElement.getAttribute("bottomPadding") || "0",
    );
  }
  if (boxElement.hasAttribute("rightPadding")) {
    box.rightPadding = parseInt(boxElement.getAttribute("rightPadding") || "0");
  }

  if (boxElement.hasAttribute("border")) {
    if (!box.pen) box.pen = {};
    box.pen.lineWidth = parseInt(boxElement.getAttribute("border") || "0");
  }

  if (boxElement.hasAttribute("borderColor")) {
    if (!box.pen) box.pen = {};
    box.pen.lineColor = boxElement.getAttribute("borderColor");
  }

  if (boxElement.hasAttribute("topBorder")) {
    if (!box.topPen) box.topPen = {};
    box.topPen.lineWidth = parseInt(
      boxElement.getAttribute("topBorder") || "0",
    );
  }

  if (boxElement.hasAttribute("topBorderColor")) {
    if (!box.topPen) box.topPen = {};
    box.topPen.lineColor = boxElement.getAttribute("topBorderColor");
  }

  if (boxElement.hasAttribute("leftBorder")) {
    if (!box.leftPen) box.leftPen = {};
    box.leftPen.lineWidth = parseInt(
      boxElement.getAttribute("leftBorder") || "0",
    );
  }

  if (boxElement.hasAttribute("leftBorderColor")) {
    if (!box.leftPen) box.leftPen = {};
    box.leftPen.lineColor = boxElement.getAttribute("leftBorderColor");
  }

  if (boxElement.hasAttribute("bottomBorder")) {
    if (!box.bottomPen) box.bottomPen = {};
    box.bottomPen.lineWidth = parseInt(
      boxElement.getAttribute("bottomBorder") || "0",
    );
  }

  if (boxElement.hasAttribute("bottomBorderColor")) {
    if (!box.bottomPen) box.bottomPen = {};
    box.bottomPen.lineColor = boxElement.getAttribute("bottomBorderColor");
  }

  if (boxElement.hasAttribute("rightBorder")) {
    if (!box.rightPen) box.rightPen = {};
    box.rightPen.lineWidth = parseInt(
      boxElement.getAttribute("rightBorder") || "0",
    );
  }

  if (boxElement.hasAttribute("rightBorderColor")) {
    if (!box.rightPen) box.rightPen = {};
    box.rightPen.lineColor = boxElement.getAttribute("rightBorderColor");
  }

  const topPen = findChildElement(boxElement, "topPen");
  if (topPen) box.topPen = parsePenElement(topPen);

  const leftPen = findChildElement(boxElement, "leftPen");
  if (leftPen) box.leftPen = parsePenElement(leftPen);

  const bottomPen = findChildElement(boxElement, "bottomPen");
  if (bottomPen) box.bottomPen = parsePenElement(bottomPen);

  const rightPen = findChildElement(boxElement, "rightPen");
  if (rightPen) box.rightPen = parsePenElement(rightPen);

  const pen = findChildElement(boxElement, "pen");
  if (pen) box.pen = parsePenElement(pen);

  return box;
}

function parsePenElement(penElement: Element): any {
  const pen = {} as any;
  if (penElement.hasAttribute("lineWidth")) {
    pen.lineWidth = parseFloat(penElement.getAttribute("lineWidth") || "0");
  }
  if (penElement.hasAttribute("lineStyle"))
    pen.lineStyle = penElement.getAttribute("lineStyle");
  if (penElement.hasAttribute("lineColor"))
    pen.lineColor = penElement.getAttribute("lineColor");
  return pen;
}

function parseStaticTextElement(element: Element, result: any): void {
  const textElement = findChildElement(element, "textElement");
  if (textElement) {
    if (textElement.hasAttribute("textAlignment")) {
      result.textAlignment = textElement.getAttribute("textAlignment");
    }

    if (textElement.hasAttribute("verticalAlignment")) {
      result.verticalAlignment = textElement.getAttribute("verticalAlignment");
    }

    if (textElement.hasAttribute("isStyledText")) {
      const isStyledText = textElement.getAttribute("isStyledText") === "true";
      result.markup = isStyledText ? "styled" : "none";
    }

    if (textElement.hasAttribute("markup")) {
      result.markup = textElement.getAttribute("markup");
    }

    const fontElement = findChildElement(textElement, "font");
    if (fontElement) {
      if (fontElement.hasAttribute("size"))
        result.fontSize = parseInt(fontElement.getAttribute("size") || "12");
      result.isBold = fontElement.getAttribute("isBold") === "true";
      result.isItalic = fontElement.getAttribute("isItalic") === "true";
      result.isUnderline = fontElement.getAttribute("isUnderline") === "true";
      if (fontElement.hasAttribute("fontName"))
        result.fontFamily = fontElement.getAttribute("fontName");
    }
  }

  const textNode = findChildElement(element, "text");
  if (textNode) {
    result.text = textNode.textContent || "";
  }

  // Parse StaticText-specific attributes
  if (element.hasAttribute("textAdjust")) {
    result.textAdjust = element.getAttribute("textAdjust");
  }
  if (element.hasAttribute("rotation")) {
    result.rotation = element.getAttribute("rotation");
  }
  if (element.hasAttribute("pattern")) {
    result.pattern = element.getAttribute("pattern");
  }
}

// Static text is shown and edited as a Text element: its text becomes a
// string literal expression, so it prints the same
function staticTextToTextField(result: any): void {
  const text = String(result.text ?? "");
  delete result.text;
  result.type = "textField";
  result.expression = `"${text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, "\\n")}"`;
  result.evaluationTime = "Now";
  result.isBlankWhenNull = false;
  if (!result.markup) result.markup = "none";
}

function parseTextFieldElement(element: Element, result: any): void {
  if (element.hasAttribute("isStretchWithOverflow")) {
    const isStretchWithOverflow =
      element.getAttribute("isStretchWithOverflow") === "true";
    result.textAdjust = isStretchWithOverflow ? "StretchHeight" : "CutText";
  }

  if (element.hasAttribute("textAdjust")) {
    result.textAdjust = element.getAttribute("textAdjust");
  }

  if (element.hasAttribute("evaluationTime")) {
    result.evaluationTime = element.getAttribute("evaluationTime");
    if (element.hasAttribute("evaluationGroup")) {
      result.evaluationGroup = element.getAttribute("evaluationGroup");
    }
  }

  if (element.hasAttribute("pattern"))
    result.pattern = element.getAttribute("pattern");
  result.isBlankWhenNull = element.hasAttribute("isBlankWhenNull")
    ? element.getAttribute("isBlankWhenNull") === "true"
    : true;

  // Parse hyperlink attributes
  if (element.hasAttribute("hyperlinkType"))
    result.hyperlinkType = element.getAttribute("hyperlinkType");
  if (element.hasAttribute("bookmarkLevel"))
    result.bookmarkLevel = parseInt(
      element.getAttribute("bookmarkLevel") || "0",
    );

  const textElement = findChildElement(element, "textElement");
  if (textElement) {
    if (textElement.hasAttribute("textAlignment")) {
      result.textAlignment = textElement.getAttribute("textAlignment");
    }

    if (textElement.hasAttribute("verticalAlignment")) {
      result.verticalAlignment = textElement.getAttribute("verticalAlignment");
    }

    if (textElement.hasAttribute("isStyledText")) {
      const isStyledText = textElement.getAttribute("isStyledText") === "true";
      result.markup = isStyledText ? "styled" : "none";
    }

    if (textElement.hasAttribute("markup")) {
      result.markup = textElement.getAttribute("markup");
    }

    if (textElement.hasAttribute("rotation")) {
      result.rotation = textElement.getAttribute("rotation");
    }

    const fontElement = findChildElement(textElement, "font");
    if (fontElement) {
      if (fontElement.hasAttribute("size"))
        result.fontSize = parseInt(fontElement.getAttribute("size") || "12");
      result.isBold = fontElement.getAttribute("isBold") === "true";
      result.isItalic = fontElement.getAttribute("isItalic") === "true";
      result.isUnderline = fontElement.getAttribute("isUnderline") === "true";
      if (fontElement.hasAttribute("fontName"))
        result.fontFamily = fontElement.getAttribute("fontName");
    }
  }

  const expressionElem = findChildElement(element, "textFieldExpression");
  if (expressionElem) {
    // Text the generator split so "$F{…}" stays text is one literal again
    result.expression = joinSplitReferences(expressionElem.textContent || "");
    // A field it shows (never "$F{…}" typed inside one quoted text)
    const isOneLiteral = /^"(?:[^"\\]|\\.)*"$/.test(result.expression.trim());
    const fieldMatch = isOneLiteral ? null : result.expression.match(/\$F\{([^}]+)\}/);
    if (fieldMatch) {
      result.fieldName = fieldMatch[1];
    }
  }

  // Parse hyperlink expressions
  const hyperlinkRefExpr = findChildElement(
    element,
    "hyperlinkReferenceExpression",
  );
  if (hyperlinkRefExpr) {
    result.hyperlinkReferenceExpression = hyperlinkRefExpr.textContent || "";
  }
  const hyperlinkAnchorExpr = findChildElement(
    element,
    "hyperlinkAnchorExpression",
  );
  if (hyperlinkAnchorExpr) {
    result.hyperlinkAnchorExpression = hyperlinkAnchorExpr.textContent || "";
  }
  const hyperlinkPageExpr = findChildElement(
    element,
    "hyperlinkPageExpression",
  );
  if (hyperlinkPageExpr) {
    result.hyperlinkPageExpression = hyperlinkPageExpr.textContent || "";
  }

  // Parse the newly added hyperlink expressions
  const hyperlinkTooltipExpr = findChildElement(
    element,
    "hyperlinkTooltipExpression",
  );
  if (hyperlinkTooltipExpr) {
    result.hyperlinkTooltipExpression = hyperlinkTooltipExpr.textContent || "";
  }
  const hyperlinkWhenExpr = findChildElement(
    element,
    "hyperlinkWhenExpression",
  );
  if (hyperlinkWhenExpr) {
    result.hyperlinkWhenExpression = hyperlinkWhenExpr.textContent || "";
  }
  const anchorNameExpr = findChildElement(element, "anchorNameExpression");
  if (anchorNameExpr) {
    result.anchorNameExpression = anchorNameExpr.textContent || "";
  }
  const bookmarkLevelExpr = findChildElement(
    element,
    "bookmarkLevelExpression",
  );
  if (bookmarkLevelExpr) {
    result.bookmarkLevelExpression = bookmarkLevelExpr.textContent || "";
  }
  const patternExpr = findChildElement(element, "patternExpression");
  if (patternExpr) {
    result.patternExpression = patternExpr.textContent || "";
  }
}

function parseImageElement(element: Element, result: any): void {
  if (element.hasAttribute("scaleImage"))
    result.scaleImage = element.getAttribute("scaleImage");
  if (element.hasAttribute("hAlign"))
    result.hAlign = element.getAttribute("hAlign");
  if (element.hasAttribute("vAlign"))
    result.vAlign = element.getAttribute("vAlign");
  if (element.hasAttribute("isUsingCache"))
    result.isUsingCache = element.getAttribute("isUsingCache") === "true";
  if (element.hasAttribute("isLazy"))
    result.isLazy = element.getAttribute("isLazy") === "true";
  if (element.hasAttribute("onErrorType"))
    result.onErrorType = element.getAttribute("onErrorType");
  if (element.hasAttribute("evaluationTime"))
    result.evaluationTime = element.getAttribute("evaluationTime");
  if (element.hasAttribute("hyperlinkType"))
    result.hyperlinkType = element.getAttribute("hyperlinkType");
  if (element.hasAttribute("rotation"))
    result.rotation = element.getAttribute("rotation");
  if (element.hasAttribute("bookmarkLevel"))
    result.bookmarkLevel = parseInt(
      element.getAttribute("bookmarkLevel") || "0",
    );

  const graphicElement = parseGraphicElement(element);
  if (Object.keys(graphicElement).length > 0) {
    Object.assign(result, graphicElement);
  }

  const imageExpression = element.querySelector("imageExpression");
  if (imageExpression) {
    result.imageExpression = imageExpression.textContent || "";
  }

  // Parse hyperlink expressions
  const hyperlinkRefExpr = findChildElement(
    element,
    "hyperlinkReferenceExpression",
  );
  if (hyperlinkRefExpr) {
    result.hyperlinkReferenceExpression = hyperlinkRefExpr.textContent || "";
  }
  const hyperlinkAnchorExpr = findChildElement(
    element,
    "hyperlinkAnchorExpression",
  );
  if (hyperlinkAnchorExpr) {
    result.hyperlinkAnchorExpression = hyperlinkAnchorExpr.textContent || "";
  }
  const hyperlinkPageExpr = findChildElement(
    element,
    "hyperlinkPageExpression",
  );
  if (hyperlinkPageExpr) {
    result.hyperlinkPageExpression = hyperlinkPageExpr.textContent || "";
  }
  const hyperlinkTooltipExpr = findChildElement(
    element,
    "hyperlinkTooltipExpression",
  );
  if (hyperlinkTooltipExpr) {
    result.hyperlinkTooltipExpression = hyperlinkTooltipExpr.textContent || "";
  }
  const hyperlinkWhenExpr = findChildElement(
    element,
    "hyperlinkWhenExpression",
  );
  if (hyperlinkWhenExpr) {
    result.hyperlinkWhenExpression = hyperlinkWhenExpr.textContent || "";
  }
  const anchorNameExpr = findChildElement(element, "anchorNameExpression");
  if (anchorNameExpr) {
    result.anchorNameExpression = anchorNameExpr.textContent || "";
  }
  const bookmarkLevelExpr = findChildElement(
    element,
    "bookmarkLevelExpression",
  );
  if (bookmarkLevelExpr) {
    result.bookmarkLevelExpression = bookmarkLevelExpr.textContent || "";
  }
}

function parseLineElement(element: Element, result: any): void {
  if (element.hasAttribute("direction")) {
    result.lineDirection = element.getAttribute("direction");
  }
  if (element.hasAttribute("evaluationTime")) {
    result.evaluationTime = element.getAttribute("evaluationTime");
  }
  // Parse the direct pen attributes on the line tag
  if (element.hasAttribute("lineWidth")) {
    result.lineWidth = parseFloat(element.getAttribute("lineWidth") || "0");
  }
  if (element.hasAttribute("lineColor")) {
    result.lineColor = element.getAttribute("lineColor");
  }
  if (element.hasAttribute("lineStyle")) {
    result.lineStyle = element.getAttribute("lineStyle");
  }

  // The pen becomes the line's own width / style / colour, which the canvas
  // and the Line panel edit (a kept pen would win over them when written)
  const { pen, ...graphicElement } = parseGraphicElement(element);
  if (Object.keys(graphicElement).length > 0) {
    Object.assign(result, graphicElement);
  }
  if (pen) {
    if (pen.lineWidth !== undefined && result.lineWidth === undefined) result.lineWidth = pen.lineWidth;
    if (pen.lineStyle && result.lineStyle === undefined) result.lineStyle = pen.lineStyle;
    if (pen.lineColor && result.lineColor === undefined) result.lineColor = pen.lineColor;
  }
}

function parseGraphicElement(element: Element): any {
  const graphicElement: any = {};

  const graphicEl = element.querySelector("graphicElement");
  if (graphicEl) {
    if (graphicEl.hasAttribute("stretchType")) {
      graphicElement.stretchType = graphicEl.getAttribute("stretchType");
    }

    if (graphicEl.hasAttribute("fill")) {
      graphicElement.fill = graphicEl.getAttribute("fill");
    }

    const penElement = graphicEl.querySelector("pen");
    if (penElement) {
      const pen: any = {};
      if (penElement.hasAttribute("lineWidth")) {
        pen.lineWidth = parseFloat(penElement.getAttribute("lineWidth") || "0");
      }
      if (penElement.hasAttribute("lineStyle")) {
        pen.lineStyle = penElement.getAttribute("lineStyle");
      }
      if (penElement.hasAttribute("lineColor")) {
        pen.lineColor = penElement.getAttribute("lineColor");
      }
      graphicElement.pen = pen;
    }
  }

  return graphicElement;
}

function parseRectangleElement(element: Element, result: any): void {
  const graphicElement = parseGraphicElement(element);
  if (Object.keys(graphicElement).length > 0) {
    Object.assign(result, graphicElement);
  }
}

function parseEllipseElement(element: Element, result: any): void {
  const graphicElement = parseGraphicElement(element);
  if (Object.keys(graphicElement).length > 0) {
    Object.assign(result, graphicElement);
  }
}

function parseFrameElement(element: Element, result: any): void {
  // Parse the attributes on the frame tag
  if (element.hasAttribute("isIgnorePagination")) {
    result.isIgnorePagination =
      element.getAttribute("isIgnorePagination") === "true";
  }
  if (element.hasAttribute("splitType")) {
    result.splitType = element.getAttribute("splitType");
  } else if (element.hasAttribute("isSplitAllowed")) {
    const isSplitAllowed = element.getAttribute("isSplitAllowed") === "true";
    result.splitType = isSplitAllowed ? "Stretch" : "Prevent";
  }
  if (element.hasAttribute("evaluationTime")) {
    result.evaluationTime = element.getAttribute("evaluationTime");
  }
  if (element.hasAttribute("printWhenGroupChanges")) {
    result.printWhenGroupChanges = element.getAttribute(
      "printWhenGroupChanges",
    );
  }

  // Recursively parse the child elements within the container
  const elements: any[] = [];
  const validElementTypes = [
    "staticText",
    "textField",
    "image",
    "line",
    "rectangle",
    "ellipse",
    "frame",
  ];

  // Iterate direct child elements
  Array.from(element.children).forEach((child) => {
    const childType = child.localName || child.tagName;
    // A Table of Contents inside a box (normal pages)
    if (childType === "frame" && readContentsList(child)) {
      elements.push(parseContentsListFrame(child));
      return;
    }
    if (validElementTypes.includes(childType)) {
      const parsedElement = parseElement(child, childType);
      if (parsedElement) {
        elements.push(parsedElement);
      }
    } else if (childType === "componentElement") {
      // A barcode in a box (tables never go in boxes)
      const parsedComponent = parseComponentElement(child);
      if (parsedComponent) {
        elements.push(parsedComponent);
      }
    }
  });

  if (elements.length > 0) {
    result.elements = elements;
  }

  // Parse layout information from the property elements
  const properties = element.querySelectorAll("property");
  properties.forEach((prop) => {
    const name = prop.getAttribute("name");
    const value = prop.getAttribute("value");
    if (name === "com.jaspersoft.studio.layout" && value) {
      if (value.includes("HorizontalLayout")) {
        result.layout = "HorizontalLayout";
      } else if (value.includes("VerticalLayout")) {
        result.layout = "VerticalLayout";
      } else if (value.includes("FreeLayout")) {
        result.layout = "FreeLayout";
      }
    }
  });
}

// A chart is an image whose setup is in CHART_BINDING_PROPERTY: it becomes the
// chart again (the picture itself is redrawn from the setup)
function restoreChart(result: any): boolean {
  const property = result.properties?.find((p: any) => p.name === CHART_BINDING_PROPERTY);
  const binding = parseChartBinding(property?.value);
  if (!binding) return false;
  result.type = "chart";
  result.binding = binding;
  result.properties = result.properties.filter((p: any) => p !== property);
  if (result.properties.length === 0) delete result.properties;
  return true;
}

if (typeof window === "undefined" && typeof DOMParser === "undefined") {
  console.warn(
    "DOMParser is not available. In Node.js environment, please use a library like xmldom.",
  );
}
