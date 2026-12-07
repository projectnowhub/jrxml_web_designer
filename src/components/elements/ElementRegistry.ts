import type { Component } from "vue";
import {
  TableOfContents,
  Banknote,
  CalendarClock,
  MapPin,
  Barcode,
  ChartColumn,
  ChartNoAxesColumnIncreasing,
  Circle,
  Columns3,
  CircleDot,
  FileDigit,
  Gauge,
  Heading1,
  Heading2,
  Image as ImageIcon,
  Images,
  LayoutPanelTop,
  List,
  ListChecks,
  Minus,
  PanelBottom,
  PanelTop,
  ShieldAlert,
  Signature,
  PenLine,
  Users,
  FileText,
  ListTodo,
  Quote,
  ScrollText,
  SeparatorHorizontal,
  LayoutGrid,
  Info,
  History,
  Square,
  SquareDashed,
  SquareSquare,
  Stamp,
  StickyNote,
  Table as TableIcon,
  TableProperties,
  TriangleAlert,
  Type as TypeIcon,
} from "@lucide/vue";
import { buildBarcodeElement } from "../../utils/barcode/barcodeTypes";
import type { DesignElement } from "../../types";
import { TABLE_HEADER_HEIGHT, TABLE_ROW_HEIGHT } from "../../utils/table/dataTable";
import { ELEMENT_DEFAULT_SIZES } from "../../constants/constants";

// Element configuration interface
export interface ElementConfig {
  type: string;
  name: string;
  /** A shorter name for the library tile only (the full name everywhere else) */
  tileName?: string;
  icon: string;
  iconComponent?: Component;
  category?: string;
  // Sub-group inside a category (Element Presets: boxes, headerFooter, headings, status, signOff)
  group?: string;
  defaultProps: Partial<DesignElement>;
  component?: any;
  validator?: (element: DesignElement) => boolean;
  serializer?: (element: DesignElement) => any;
  deserializer?: (data: any) => DesignElement;
}

// Element registry class
export class ElementRegistry {
  private static instance: ElementRegistry;
  private elements: Map<string, ElementConfig> = new Map();

  private constructor() {
    this.registerDefaultElements();
  }

  public static getInstance(): ElementRegistry {
    if (!ElementRegistry.instance) {
      ElementRegistry.instance = new ElementRegistry();
    }
    return ElementRegistry.instance;
  }

  // Register default elements
  private registerDefaultElements(): void {
    this.registerElement({
      type: "textField",
      name: "elementNames.textField",
      icon: "T",
      iconComponent: TypeIcon,
      category: "basic",
      defaultProps: {
        type: "textField",
        x: 0,
        y: 0,
        width: 100,
        height: 20,
        expression: '"Text"',
        evaluationTime: "Now",
        evaluationGroup: "",
        pattern: "",
        isBlankWhenNull: false,
        hyperlinkType: "None",
        bookmarkLevel: 0,
        markup: "html",
        // Style properties
        fontFamily: "SansSerif",
        fontSize: 12,
        isBold: false,
        isItalic: false,
        isUnderline: false,
        textAlignment: "Left",
        verticalAlignment: "Top",
      },
    });

    // Section Heading and Sub-heading, right after Text: used on almost every
    // page (they number themselves and fill the Table of Contents). Built by
    // buildReportPart() in utils/reportParts.ts
    (
      [
        { type: "partSectionHeading", iconComponent: Heading1 },
        { type: "partSubHeading", iconComponent: Heading2 },
      ] as const
    ).forEach(({ type, iconComponent }) =>
      this.registerElement({
        type,
        name: `elementNames.${type}`,
        icon: "☐",
        iconComponent,
        category: "basic",
        defaultProps: { type: "frame", x: 0, y: 0, width: 200, height: 100, elements: [] },
      }),
    );

    this.registerElement({
      type: "image",
      name: "elementNames.image",
      icon: "◻",
      iconComponent: ImageIcon,
      category: "basic",
      defaultProps: {
        type: "image",
        x: 0,
        y: 0,
        ...ELEMENT_DEFAULT_SIZES.image,
        imageExpression: "",
        scaleType: "FillFrame",
        hAlign: "Center",
        vAlign: "Middle",
        isUsingCache: true,
        isLazy: false,
        onErrorType: "Error",
        evaluationTime: "Now",
      },
    });

    this.registerElement({
      type: "line",
      name: "elementNames.line",
      icon: "─",
      iconComponent: Minus,
      category: "basic",
      defaultProps: {
        type: "line",
        x: 0,
        y: 0,
        width: 100,
        height: 2,
        lineDirection: "TopDown",
        lineWidth: 1,
        // New properties
        isPrintRepeatedValues: true,
        printWhenExpression: "",
      },
    });

    this.registerElement({
      type: "rectangle",
      name: "elementNames.rectangle",
      icon: "▭",
      iconComponent: Square,
      category: "basic",
      defaultProps: {
        type: "rectangle",
        x: 0,
        y: 0,
        ...ELEMENT_DEFAULT_SIZES.rectangle,
        mode: "Transparent",
        // New properties
        isPrintRepeatedValues: true,
        isRemoveLineWhenBlank: false,
        printWhenExpression: "",
      },
    });

    this.registerElement({
      type: "ellipse",
      name: "elementNames.ellipse",
      icon: "◯",
      iconComponent: Circle,
      category: "basic",
      defaultProps: {
        type: "ellipse",
        x: 0,
        y: 0,
        ...ELEMENT_DEFAULT_SIZES.ellipse,
        mode: "Transparent",
        // New properties
        isPrintRepeatedValues: true,
        isRemoveLineWhenBlank: false,
        printWhenExpression: "",
      },
    });

    this.registerElement({
      type: "frame",
      name: "elementNames.frame",
      icon: "☐",
      iconComponent: SquareDashed,
      category: "basic",
      defaultProps: {
        type: "frame",
        x: 0,
        y: 0,
        width: 200,
        height: 100,
        backcolor: "#FFFFFF",
        mode: "Transparent", // Default to transparent
        elements: [],
        layout: "FreeLayout",
        // New properties
        printWhenExpression: "",
        isIgnorePagination: false,
        isSplitAllowed: true,
        splitType: "Stretch",
        isRemoveLineWhenBlank: false,
        isPrintRepeatedValues: true,
      },
    });

    // Table: starts empty (3 columns, one row); data is dropped on it from
    // the "Report Data" list. Its size follows its content (utils/table/dataTable.ts).
    this.registerElement({
      type: "table",
      name: "elementNames.table",
      icon: "⊞",
      iconComponent: TableIcon,
      category: "basic",
      defaultProps: {
        type: "table",
        x: 50,
        y: 20,
        width: 455,
        height: TABLE_HEADER_HEIGHT + TABLE_ROW_HEIGHT,
        headerHeight: TABLE_HEADER_HEIGHT,
        rowHeight: TABLE_ROW_HEIGHT,
      },
    });

    // Chart: one tile for the nine chart types. Clicking it asks for a type;
    // dragging it drops a bar chart. Built by buildChartElement() (utils/chart).
    this.registerElement({
      type: "chart",
      name: "elementNames.chart",
      icon: "▊",
      iconComponent: ChartColumn,
      category: "basic",
      defaultProps: { type: "chart", x: 0, y: 0, width: 320, height: 200 },
    });

    // Custom table ("Typed by me" content of a Table): a grid the user types into
    // (cells, merges, fills). Built by buildCustomTable() in utils/customTable.ts;
    // edited on the canvas
    this.registerElement({
      type: "customTable",
      name: "elementNames.customTable",
      icon: "⊞",
      iconComponent: TableProperties,
      // Not a tile of its own: the Table tile makes a table, typed or with project data
      category: "hidden",
      defaultProps: { type: "customTable", x: 0, y: 0, width: 300, height: 60 },
    });

    // Table of Contents tile: on a contents page (one there) or any normal page
    // (as many as wanted); never on the cover
    this.registerElement({
      type: "partContentsList",
      name: "elementNames.partContentsList",
      tileName: "elementLibrary.tileNames.partContentsList",
      icon: "≡",
      iconComponent: TableOfContents,
      category: "basic",
      defaultProps: { type: "contentsList", x: 0, y: 0, width: 400, height: 22 },
    });

    // The contents list element itself (no tile of its own)
    this.registerElement({
      type: "contentsList",
      name: "elementNames.contentsList",
      icon: "≡",
      iconComponent: TableOfContents,
      category: "hidden",
      defaultProps: { type: "contentsList", x: 0, y: 0, width: 400, height: 22 },
    });

    // Barcode element
    this.registerElement({
      type: "barcode",
      name: "elementNames.barcode",
      icon: "▐",
      iconComponent: Barcode,
      category: "basic",
      defaultProps: buildBarcodeElement("Code128"),
    });

    // Frame templates: styled frames with placeholder content.
    // The actual element is built by buildFrameTemplate() in utils/framePresets.ts.
    // Element presets: ready-made boxes (a frame with its parts)
    const elementPresets: Array<{ type: string; name: string; iconComponent: Component }> = [
      {
        type: "frameKpiCard",
        name: "elementNames.frameKpiCard",
        iconComponent: Gauge,
      },
      {
        type: "frameAlertBox",
        name: "elementNames.frameAlertBox",
        iconComponent: TriangleAlert,
      },
      {
        type: "frameTitledSection",
        name: "elementNames.frameTitledSection",
        iconComponent: PanelTop,
      },
      {
        type: "framePhotoCard",
        name: "elementNames.framePhotoCard",
        iconComponent: Images,
      },
    ];
    elementPresets.forEach(({ type, name, iconComponent }) =>
      this.registerElement({
        type,
        name,
        icon: "☐",
        iconComponent,
        category: "frames",
        group: "boxes",
        defaultProps: { type: "frame", x: 0, y: 0, width: 200, height: 100, elements: [] },
      }),
    );

    // More element presets, from a monthly project report: header banner, footer,
    // headings, legend, sign-off... Built by buildReportPart() in utils/reportParts.ts
    const reportParts: Array<{ type: string; group: string; iconComponent: Component }> = [
      { type: "partReportHeader", group: "headerFooter", iconComponent: LayoutPanelTop },
      { type: "partPageFooter", group: "headerFooter", iconComponent: PanelBottom },
      { type: "partExecutiveSummary", group: "headings", iconComponent: FileText },
      { type: "partKeyPoints", group: "headings", iconComponent: ListTodo },
      { type: "partQuote", group: "headings", iconComponent: Quote },
      { type: "partDisclaimer", group: "headings", iconComponent: ScrollText },
      { type: "partSectionDivider", group: "headings", iconComponent: SeparatorHorizontal },
      // { type: "partNote", group: "headings", iconComponent: StickyNote },
      { type: "partRiskLegend", group: "status", iconComponent: List },
      { type: "partStatusDot", group: "status", iconComponent: CircleDot },
      { type: "partSignOff", group: "signOff", iconComponent: Signature },
      { type: "partSignatureBlock", group: "signOff", iconComponent: PenLine },
      { type: "partApprovalBlock", group: "signOff", iconComponent: Users },
      { type: "partSummaryCards", group: "boxes", iconComponent: LayoutGrid },
      { type: "partInfoBox", group: "boxes", iconComponent: Info },
      { type: "tableKeyValue", group: "tables", iconComponent: TableProperties },
      { type: "tableFinancial", group: "tables", iconComponent: Banknote },
      { type: "tableProgress", group: "tables", iconComponent: ChartNoAxesColumnIncreasing },
      { type: "tableComparison", group: "tables", iconComponent: Columns3 },
      { type: "tableActionPlan", group: "tables", iconComponent: ListChecks },
      { type: "tableRiskRegister", group: "tables", iconComponent: ShieldAlert },
      { type: "tableRevisionHistory", group: "tables", iconComponent: History },
    ];
    reportParts.forEach(({ type, group, iconComponent }) =>
      this.registerElement({
        type,
        name: `elementNames.${type}`,
        icon: "☐",
        iconComponent,
        category: "frames",
        group,
        defaultProps: { type: "frame", x: 0, y: 0, width: 200, height: 100, elements: [] },
      }),
    );

    // Composite elements
    // Page border: a frame in the Background band around every page
    this.registerElement({
      type: "framePageBorder",
      name: "elementNames.framePageBorder",
      icon: "☐",
      iconComponent: SquareSquare,
      category: "composite",
      defaultProps: { type: "frame", x: 0, y: 0, width: 200, height: 100, elements: [] },
    });

    // Watermark: faint text or a faded picture behind every page, an image in
    // the Background band built by buildWatermarkElement() in utils/watermark/
    this.registerElement({
      type: "watermark",
      name: "elementNames.watermark",
      icon: "W",
      iconComponent: Stamp,
      category: "composite",
      defaultProps: { type: "image", x: 0, y: 0, width: 200, height: 100 },
    });

    // Page number: a text field built by buildPaginationElement() in
    // utils/paginationPresets.ts. Clicking the tile asks where on the page it goes.
    this.registerElement({
      type: "pageNumber",
      name: "elementNames.pageNumber",
      icon: "#",
      iconComponent: FileDigit,
      category: "composite",
      defaultProps: { type: "textField", x: 0, y: 0, width: 120, height: 20 },
    });

    // Date: a text field that fills in a date by itself, built by
    // buildDateElement() in utils/dateElement.ts
    this.registerElement({
      type: "dateTime",
      name: "elementNames.dateTime",
      icon: "D",
      iconComponent: CalendarClock,
      category: "composite",
      defaultProps: { type: "textField", x: 0, y: 0, width: 160, height: 20 },
    });

    // Location: a box with a map of the place and its address, built by
    // buildLocationElement() in utils/location/locationElement.ts
    this.registerElement({
      type: "location",
      name: "elementNames.location",
      icon: "L",
      iconComponent: MapPin,
      category: "composite",
      defaultProps: { type: "frame", x: 0, y: 0, width: 300, height: 240, elements: [] },
    });
  }

  // Register an element
  public registerElement(config: ElementConfig): void {
    this.elements.set(config.type, config);
  }

  // Register multiple elements
  public registerElements(configs: ElementConfig[]): void {
    configs.forEach((config) => this.registerElement(config));
  }

  // Get an element's config
  public getElementConfig(type: string): ElementConfig | undefined {
    return this.elements.get(type);
  }

  // Get all element configs
  public getAllElements(): ElementConfig[] {
    return Array.from(this.elements.values());
  }

  // Get element configs by category
  public getByCategory(category: string): ElementConfig[] {
    return Array.from(this.elements.values()).filter(
      (e) => e.category === category,
    );
  }

  // Get the list of element types
  public getElementTypes(): string[] {
    return Array.from(this.elements.keys());
  }

  // Create an element instance
  public createElement(
    type: string,
    overrides: Partial<DesignElement> = {},
  ): DesignElement {
    const config = this.getElementConfig(type);
    if (!config) {
      throw new Error(`Unknown element type: ${type}`);
    }

    // Composite elements use the actual type from defaultProps (e.g. textField)
    const actualType = config.defaultProps.type || type;

    return {
      ...config.defaultProps,
      ...overrides,
      type: actualType,
    } as DesignElement;
  }

  // Validate an element
  public validateElement(element: DesignElement): boolean {
    const config = this.getElementConfig(element.type);
    if (!config) {
      return false;
    }

    if (config.validator) {
      return config.validator(element);
    }

    // Default validation: check required properties
    return (
      typeof element.x === "number" &&
      typeof element.y === "number" &&
      typeof element.width === "number" &&
      typeof element.height === "number" &&
      element.width >= 0 &&
      element.height >= 0
    );
  }

  // Serialize an element
  public serializeElement(element: DesignElement): any {
    const config = this.getElementConfig(element.type);
    if (config?.serializer) {
      return config.serializer(element);
    }

    // Default serialization
    return { ...element };
  }

  // Deserialize an element
  public deserializeElement(type: string, data: any): DesignElement {
    const config = this.getElementConfig(type);
    if (!config) {
      throw new Error(`Unknown element type: ${type}`);
    }

    if (config.deserializer) {
      return config.deserializer(data);
    }

    // Default deserialization
    return {
      ...config.defaultProps,
      ...data,
      type,
    } as DesignElement;
  }

  // Load an element's component dynamically
  public async loadElementComponent(type: string): Promise<any> {
    const config = this.getElementConfig(type);
    if (!config) {
      throw new Error(`Unknown element type: ${type}`);
    }

    if (config.component) {
      return config.component;
    }

    // Dynamically load the component
    try {
      const componentMap: Record<string, string> = {
        textField: "./TextFieldElement.vue",
        image: "./ImageElement.vue",
        line: "./LineElement.vue",
        rectangle: "./RectangleElement.vue",
        ellipse: "./EllipseElement.vue",
        frame: "./FrameElement.vue",
        table: "./TableElement.vue",
      };

      const componentPath = componentMap[type];
      if (componentPath) {
        const module = await import(/* @vite-ignore */ componentPath);
        config.component = module.default;
        return module.default;
      }
    } catch (error) {
      console.error(
        `Failed to load component for element type ${type}:`,
        error,
      );
    }

    return null;
  }

  // Check whether an element type exists
  public hasElement(type: string): boolean {
    return this.elements.has(type);
  }

  // Remove an element type
  public removeElement(type: string): boolean {
    return this.elements.delete(type);
  }

  // Clear all elements
  public clearElements(): void {
    this.elements.clear();
  }
}

// Export the default instance
export const elementRegistry = ElementRegistry.getInstance();

// Export registration helper functions
export function registerElement(config: ElementConfig): void {
  elementRegistry.registerElement(config);
}

export function registerElements(configs: ElementConfig[]): void {
  elementRegistry.registerElements(configs);
}

export function createElement(
  type: string,
  overrides: Partial<DesignElement> = {},
): DesignElement {
  return elementRegistry.createElement(type, overrides);
}

export function getElementConfig(type: string): ElementConfig | undefined {
  return elementRegistry.getElementConfig(type);
}

export function getAllElements(): ElementConfig[] {
  return elementRegistry.getAllElements();
}
