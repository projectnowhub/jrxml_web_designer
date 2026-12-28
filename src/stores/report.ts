// The report being designed: its JSON model (page settings, bands and their
// elements, fields, parameters, datasets, saved table styles, variables,
// groups), the JRXML written from it, and undo/redo over the model.
//
// One designer at a time uses it: the designer calls reset() when it opens,
// so each visit starts from a new report, as before the store existed.
//
// Panels and the canvas change the model directly and call
// saveStateToHistory() BEFORE a change (one undo step per user action) and
// updateJrxml() after it.
import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import type { Band, BandType, DesignElement, ReportField, ReportParameter, ReportProperties, TableDataset } from "@/types";
import type { SavedTableStyle } from "@/types/dataSource";
import { useUndoRedo } from "@/composables/useUndoRedo";
import { generateJRXMLContent } from "@/utils/jrxmlGenerator";
import { ensureUniqueUuids } from "@/utils/elementUtils";
import { resetBoxPhotos } from "@/utils/framePresets";
import { cleanLegacyAutoDate } from "@/utils/autoDate";
import { ensureUniqueTableDatasets } from "@/utils/table/tableDocument";
import { normalPagesEnd, shiftPages, specialPageArea, specialPages } from "@/utils/specialPages";
import { announceSectionFit, keepElementsInSections } from "@/utils/sectionFit";
import { fitContentsPages, fitListDecorations, NEW_REPORT_HEADING_NUMBERING, syncHeadings } from "@/utils/headingSync";
import { unwrapLegacyCoverFrames } from "@/utils/pageDesigns";
import { syncLocations, syncProjectPlaces } from "@/utils/location/locationElement";
import { syncTotals } from "@/utils/customTable";
import { keepCaptionsInSections } from "@/utils/table/tableCaption";
import { keepTextsOneLineTall } from "@/utils/textHeightSync";
import { syncWatermarks } from "@/utils/watermark/watermarkElement";
import { syncProjectValues } from "@/utils/projectValue";
import { projectFieldCatalog } from "@/utils/projectFieldCatalog";
import { loadReportDefaults } from "@/utils/reportDefaults";
import { useEditorStore } from "./editor";
import type { TemplateWorkingState } from "@/types/template";
import { useSelectionStore } from "./selection";
import { useUserSettingsStore } from "./userSettings";
import { loadUserTableStyles, reconcileTableStyles, storeUserTableStyles } from "@/utils/userTableStyles";
import { useFilesStore } from "./files";
import {
  ALL_CONFIGURABLE_BANDS,
  BAND_CONSTANTS,
  BAND_HEIGHT_CONSTANTS,
  BAND_TYPE_CONSTANTS,
  FONT_CONSTANTS,
  HISTORY_CONSTANTS,
  REPORT_CONSTANTS,
  getEffectiveDefaultBandConfig,
  getEffectiveDefaultBandLimits,
} from "@/constants/constants";

// What undo/redo restores: the whole report
export interface ReportSnapshot {
  reportProperties: ReportProperties;
  bands: Band[];
  pageCount: number;
  reportFields: ReportField[];
  reportParameters: ReportParameter[];
  subDatasets: TableDataset[];
  reportVariables: any[];
  reportGroups: any[];
}

// A report as it is opened (a saved file, browser storage, imported JRXML);
// anything missing gets its new-report value
export interface ReportData {
  reportProperties?: Partial<ReportProperties> | null;
  bands?: Band[] | null;
  pageCount?: number | null;
  reportFields?: ReportField[] | null;
  reportParameters?: ReportParameter[] | null;
  subDatasets?: TableDataset[] | null;
  reportVariables?: any[] | null;
  reportGroups?: any[] | null;
  jrxmlContent?: string | null;
}

// A new report: the paper, margins and font of Default Settings (kept in this
// browser, utils/reportDefaults.ts)
function newReportProperties(): ReportProperties {
  const defaults = loadReportDefaults();
  return {
    name: "NewReport",
    pageWidth: defaults.pageWidth,
    pageHeight: defaults.pageHeight,
    leftMargin: defaults.leftMargin,
    rightMargin: defaults.rightMargin,
    topMargin: defaults.topMargin,
    bottomMargin: defaults.bottomMargin,
    defaultFont: { ...defaults.font },
    bandLimits: getEffectiveDefaultBandLimits(),
    headingNumbers: { ...NEW_REPORT_HEADING_NUMBERING },
  };
}

// The bands of a new report: the parts chosen in Default Settings, at the
// user's default heights; Detail takes the rest of the default page
// The order of the page sections, top to bottom (the Background, behind the
// page, first, as the JRXML writes it). It never changes: turning a section
// off and on again puts it back in its place.
const SECTION_ORDER = [
  "background",
  "title",
  "pageHeader",
  "columnHeader",
  "detail",
  "columnFooter",
  "pageFooter",
  "lastPageFooter",
  "summary",
  "noData",
];
function sortBandsInPageOrder(list: Band[]): Band[] {
  const rank = (type: string) => {
    const at = SECTION_ORDER.indexOf(type);
    return at === -1 ? SECTION_ORDER.length : at;
  };
  return list
    .map((band, index) => ({ band, index }))
    .sort((a, b) => rank(a.band.type) - rank(b.band.type) || a.index - b.index)
    .map(({ band }) => band);
}

function newBands(): Band[] {
  const defaults = loadReportDefaults();
  const config = getEffectiveDefaultBandConfig();
  const height = (type: string) =>
    config[type]?.defaultHeight ?? (BAND_HEIGHT_CONSTANTS[type as keyof typeof BAND_HEIGHT_CONSTANTS] || 0);
  const others = defaults.bandTypes.filter(
    (type) => type !== BAND_TYPE_CONSTANTS.DETAIL && type !== BAND_TYPE_CONSTANTS.BACKGROUND,
  );
  const printable = defaults.pageHeight - defaults.topMargin - defaults.bottomMargin;
  const detail = Math.max(50, printable - others.reduce((sum, type) => sum + height(type), 0));
  return sortBandsInPageOrder(
    defaults.bandTypes.map((type) => ({
      type,
      height: type === BAND_TYPE_CONSTANTS.DETAIL ? detail : height(type),
      elements: [],
    })),
  );
}

export const useReportStore = defineStore("report", () => {
  // The JRXML written from the model (shown, validated and saved)
  const jrxmlContent = ref("");
  const reportProperties = ref<ReportProperties>(newReportProperties());
  const bands = ref<Band[]>(newBands());
  // Designer pages (Detail bands separated by page breaks)
  const pageCount = ref(1);
  const reportFields = ref<ReportField[]>([]);
  const reportParameters = ref<ReportParameter[]>([]);
  const subDatasets = ref<TableDataset[]>([]);
  // Table styles the user saved in this report (built-in ones are not listed)
  // The user's saved table styles ("My styles"): theirs, not the template's
  // (utils/userTableStyles.ts), so they are not part of undo either
  const tableStyles = ref<SavedTableStyle[]>(loadUserTableStyles());
  // A change to the list (save, update, rename, delete): kept for the user
  // and saved with their Default Settings
  function setTableStyles(list: SavedTableStyle[]): void {
    tableStyles.value = list;
    storeUserTableStyles(list);
    useUserSettingsStore().noteChange();
  }
  // The list read again (the user's settings arrived from the server); the
  // open template's tables follow it as on opening
  function refreshTableStyles(): void {
    tableStyles.value = loadUserTableStyles();
    if (reconcileTableStyles(bands.value, tableStyles.value)) updateJrxml();
  }
  const reportVariables = ref<any[]>([]);
  const reportGroups = ref<any[]>([]);

  // Page size, and how many designer pages there are (the last page that has
  // Detail content, or more when pages were added)
  const paperWidth = computed(() => reportProperties.value?.pageWidth || REPORT_CONSTANTS.DEFAULT_PAGE_WIDTH);
  const paperHeight = computed(() => reportProperties.value?.pageHeight || REPORT_CONSTANTS.DEFAULT_PAGE_HEIGHT);
  // The cover and contents pages at the front (utils/specialPages.ts)
  const special = computed(() => specialPages(reportProperties.value));
  const totalPages = computed(() => {
    const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
    const lastPage = Math.max(0, ...(detail?.elements ?? []).map((e: any) => e.pageIndex || 0));
    // Always one normal page after the special ones (and before the last page)
    return Math.max(pageCount.value, lastPage + 1, special.value.count + 1 + (special.value.last ? 1 : 0));
  });
  // The last page is the final page: the report's properties carry the page
  // count, so pageKind (utils/specialPages.ts) knows which page it is
  watch(
    () => [totalPages.value, reportProperties.value] as const,
    ([total, props]) => {
      if (props && props.pageCount !== total) props.pageCount = total;
    },
    { flush: "sync", immediate: true },
  );
  // Height of the printable area (the whole page inside the margins)
  const printableHeight = computed(
    () => paperHeight.value - (reportProperties.value?.topMargin || 0) - (reportProperties.value?.bottomMargin || 0),
  );
  const printableWidth = computed(
    () => paperWidth.value - (reportProperties.value?.leftMargin || 0) - (reportProperties.value?.rightMargin || 0),
  );

  // Undo/redo snapshots the whole model. Every change records a step BEFORE
  // changing anything (saveStateToHistory); one user action = one step.
  const history = useUndoRedo<ReportSnapshot>({
    maxHistorySize: HISTORY_CONSTANTS.MAX_HISTORY_SIZE,
    getState: () => ({
      reportProperties: reportProperties.value,
      bands: bands.value,
      pageCount: pageCount.value,
      reportFields: reportFields.value,
      reportParameters: reportParameters.value,
      subDatasets: subDatasets.value,
      reportVariables: reportVariables.value,
      reportGroups: reportGroups.value,
    }),
    applyState: (state) => {
      reportProperties.value = state.reportProperties;
      bands.value = state.bands;
      pageCount.value = state.pageCount;
      reportFields.value = state.reportFields;
      reportParameters.value = state.reportParameters;
      subDatasets.value = state.subDatasets;
      reportVariables.value = state.reportVariables;
      reportGroups.value = state.reportGroups;
    },
  });

  // A read-only template (a default template being looked at): nothing may
  // change it. The designer turns every editing tool off; as a safety net, a
  // change that still gets through (it records its step first) is put back at
  // the next JRXML write, and `blockedChanges` goes up so the designer can say why
  const readOnly = ref(false);
  const blockedChanges = ref(0);
  let lockedSnapshot: string | null = null;

  // Goes up with every step the user takes (a change recorded for undo, an
  // undo, a redo): a JRXML write without one is the designer's own (a sync, a
  // library loaded, the project's name read), saved without "Saving…"
  const userSteps = ref(0);

  // Whether Undo / Redo would change something: the header greys its buttons
  // out and the keys say "nothing to undo" otherwise. Worked out after every
  // JRXML write, undo, redo and opening (not on every edit: it compares steps)
  const canUndo = ref(false);
  const canRedo = ref(false);
  function refreshUndoRedo(): void {
    canUndo.value = !readOnly.value && history.canUndo();
    canRedo.value = !readOnly.value && history.canRedo();
  }

  function saveStateToHistory(): void {
    if (readOnly.value) {
      if (lockedSnapshot === null) lockedSnapshot = JSON.stringify(history.snapshot());
      return;
    }
    history.saveStateToHistory();
    userSteps.value++;
    // A new step drops what could be redone
    canRedo.value = false;
  }

  // The model and its undo / redo steps, for the browser's working copy
  function workingState(): TemplateWorkingState {
    const { undo, redo } = history.stacks();
    return { model: history.snapshot(), undo, redo };
  }
  // A working copy put back (the open template after a refresh): its model
  // and its steps, so undo goes on where it was
  function restoreWorkingState(state: TemplateWorkingState): void {
    history.restore(state.model);
    history.setStacks(state.undo, state.redo);
    reconcileTableStyles(bands.value, tableStyles.value);
    useSelectionStore().reset();
    updateJrxml();
  }

  function undo(): boolean {
    const done = history.undo();
    if (done) userSteps.value++;
    return done;
  }

  function redo(): boolean {
    const done = history.redo();
    if (done) userSteps.value++;
    return done;
  }

  // Detail takes the page height the other bands leave (Background is drawn
  // under them and doesn't count)
  function fitBandsToPage() {
    const p = reportProperties.value;
    const available = paperHeight.value - (p?.topMargin || 0) - (p?.bottomMargin || 0);
    const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
    if (!detail) return;
    const others = bands.value
      .filter((b) => b !== detail && b.type !== BAND_TYPE_CONSTANTS.BACKGROUND)
      .reduce((sum, b) => sum + (b.height || 0), 0);
    detail.height = Math.max(BAND_CONSTANTS.MIN_HEIGHT, available - others);
  }

  // The most a band may grow to (its maximum setting and the room left on the
  // page), as when an element is dropped in it; Detail fills what is left
  function bandMaxHeight(bandIndex: number): number {
    const band = bands.value[bandIndex];
    if (!band) return 0;
    if (band.type === BAND_TYPE_CONSTANTS.DETAIL || band.type === BAND_TYPE_CONSTANTS.BACKGROUND) return band.height;
    const limits = reportProperties.value?.bandLimits?.[band.type] ??
      getEffectiveDefaultBandLimits()[band.type] ?? { min: 20, max: 70 };
    const others = bands.value
      .filter((b, i) => i !== bandIndex && b.type !== BAND_TYPE_CONSTANTS.DETAIL && b.type !== BAND_TYPE_CONSTANTS.BACKGROUND)
      .reduce((sum, b) => sum + (b.height || 0), 0);
    const room = printableHeight.value - others - (BAND_CONSTANTS.MIN_HEIGHT || 20);
    return Math.max(band.height, Math.min(typeof limits.max === "number" ? limits.max : 70, room));
  }

  // The area an element is placed in: a cover / contents page is the whole
  // (printable or sheet) page; otherwise the band, which may grow to maxHeight
  function sectionArea(bandIndex: number, pageIndex?: number) {
    const band = bands.value[bandIndex];
    const special = band?.type === BAND_TYPE_CONSTANTS.DETAIL ? specialPageArea(reportProperties.value, pageIndex) : null;
    if (special) {
      const width = Math.round(special.width);
      const height = Math.round(special.height);
      return { width, height, maxHeight: height };
    }
    const p = reportProperties.value;
    return {
      width: Math.round(paperWidth.value - (p?.leftMargin || 0) - (p?.rightMargin || 0)),
      height: band?.height ?? 0,
      maxHeight: bandMaxHeight(bandIndex),
    };
  }

  // The element being typed in is left where it is until the typing ends
  function editedElement(): DesignElement | null {
    const editing = useSelectionStore().editingElement;
    if (!editing) return null;
    const band = bands.value[editing.bandIndex];
    const top = band?.elements[editing.parentFrameIndex ?? editing.elementIndex];
    return (editing.parentFrameIndex === undefined ? top : null) ?? null;
  }

  // The item being typed in, also a box's part
  function typedItem(): DesignElement | null {
    const editing = useSelectionStore().editingElement;
    if (!editing) return null;
    const band = bands.value[editing.bandIndex];
    if (editing.parentFrameIndex === undefined) return band?.elements[editing.elementIndex] ?? null;
    const box = band?.elements[editing.parentFrameIndex] as (DesignElement & { elements?: DesignElement[] }) | undefined;
    return box?.elements?.[editing.elementIndex] ?? null;
  }

  // `count` empty pages at `at` (later pages, the last page among them, move
  // down); no undo step of its own
  function insertPages(at: number, count = 1): void {
    const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
    const total = totalPages.value;
    if (detail) shiftPages(detail.elements, at, count);
    pageCount.value = total + count;
  }
  // Where a new normal page goes at the end: before the last page, if any
  const normalEnd = () => normalPagesEnd(reportProperties.value, totalPages.value);

  // Every element kept inside its page section (utils/sectionFit.ts)
  function keepInSections() {
    const editing = editedElement();
    const notices = keepElementsInSections({
      bands: bands.value,
      props: reportProperties.value,
      area: sectionArea,
      totalPages: () => totalPages.value,
      addPageAfter: (pageIndex) => {
        insertPages(pageIndex + 1);
        return pageIndex + 1;
      },
      fitBandsToPage,
      skip: (element) => element === editing,
    });
    if (notices.length) announceSectionFit(notices);
    return notices.length > 0;
  }

  // Page size, margins or the other bands' heights changed: Detail follows
  watch(
    [
      paperHeight,
      () => reportProperties.value?.topMargin,
      () => reportProperties.value?.bottomMargin,
      () =>
        bands.value
          .filter((b) => b.type !== BAND_TYPE_CONSTANTS.DETAIL && b.type !== BAND_TYPE_CONSTANTS.BACKGROUND)
          .map((b) => b.height)
          .join(","),
    ],
    fitBandsToPage,
  );

  // Bumped each time updateJrxml() writes a different JRXML: the designer
  // auto-saves on it (loading a file sets jrxmlContent without bumping it)
  const jrxmlVersion = ref(0);
  let writing = false;
  const isWritingJrxml = () => writing;

  // Rewrite the JRXML after a change (the bands are fitted to the page first)
  function updateJrxml() {
    if (writing) return;
    writing = true;
    try {
      // A change to a read-only template: put back
      if (readOnly.value && lockedSnapshot !== null) {
        history.restore(JSON.parse(lockedSnapshot) as ReportSnapshot);
        lockedSnapshot = null;
        blockedChanges.value++;
      }
      if (!reportProperties.value || !bands.value || !reportFields.value || !reportParameters.value) return;
      fitBandsToPage();
      // A table with a title keeps the title's room above it in its section
      // (not while dragging or resizing: it settles when the drag ends)
      if (!useEditorStore().isDraggingOrResizing) keepCaptionsInSections(bands.value);
      // Headings renumbered, contents lists that follow them rebuilt (part of
      // the change being written, so the same undo step)
      syncHeadings(bands.value, reportProperties.value);
      // Linked details show their field names and following places stay
      // empty (a template has no project: the PDF prints the run's project's)
      const catalog = projectFieldCatalog();
      syncProjectValues(bands.value, catalog);
      syncProjectPlaces(bands.value, catalog.location, true);
      // Locations: their parts laid out, their address written from the setup
      syncLocations(bands.value, {
        fontFamily: reportProperties.value.defaultFont?.name,
        fontSize: reportProperties.value.defaultFont?.size,
      });
      // The watermark covers the printable area of every page
      syncWatermarks(bands.value, { width: printableWidth.value, height: printableHeight.value });
      // Typed tables: the sums in their total row follow the numbers above
      for (const band of bands.value) {
        for (const element of band.elements) if (element.type === "customTable") syncTotals(element.table);
      }
      // Texts at least one line of their font tall, or the PDF leaves them out
      // (not while dragging or resizing, nor the text being typed in)
      if (!useEditorStore().isDraggingOrResizing) {
        const typing = typedItem();
        keepTextsOneLineTall(bands.value, reportProperties.value.defaultFont?.size, (element) => element === typing);
      }
      // Everything inside its section: what doesn't fit at the bottom of a
      // page carries on onto the next (not while dragging or resizing: the
      // canvas keeps that in bounds itself)
      if (!useEditorStore().isDraggingOrResizing && keepInSections()) {
        // (a table moved up keeps its title's room)
        if (keepCaptionsInSections(bands.value)) keepInSections();
        // Pages added: the headings' pages follow
        syncHeadings(bands.value, reportProperties.value);
      }
      // A Table of Contents on contents pages gets the contents pages it needs
      const before = totalPages.value;
      const added = fitContentsPages(bands.value, reportProperties.value);
      if (added) {
        pageCount.value = Math.max(1, before + added);
        // The new pages' decorations fit their own rows
        fitListDecorations(bands.value, reportProperties.value);
      }
      const content = generateJRXMLContent(
        propertiesForJrxml(),
        bands.value,
        reportFields.value,
        reportParameters.value,
        subDatasets.value,
        tableStyles.value,
        reportVariables.value,
        [],
        reportGroups.value,
        totalPages.value,
      );
      if (content !== jrxmlContent.value) {
        // The first JRXML of a report: its state is the first undo step
        if (!useEditorStore().isDraggingOrResizing && history.historyStack.value.length === 0) {
          history.saveStateToHistory();
        }
        jrxmlContent.value = content;
        jrxmlVersion.value++;
      }
    } catch (error) {
      console.error("Failed to update JRXML:", error);
    } finally {
      writing = false;
      refreshUndoRedo();
    }
  }

  // The bands the report has, in order (the Page Settings band switches)
  const bandTypes = computed<BandType[]>(() => bands.value.map((b) => b.type));

  // Turn bands on or off (one undo step): new bands get the user's default
  // height and go in their usual place; Detail always stays. `record: false`:
  // part of a step recorded before (the AI assistant's message)
  function setBandTypes(types: BandType[], options: { record?: boolean } = {}) {
    const wanted = new Set<string>([...types, BAND_TYPE_CONSTANTS.DETAIL]);
    const present = new Set<string>(bandTypes.value);
    const toRemove = [...present].filter((type) => !wanted.has(type));
    const toAdd = [...wanted].filter((type) => !present.has(type));
    if (!toRemove.length && !toAdd.length) return;
    if (readOnly.value) {
      blockedChanges.value++;
      return;
    }
    if (options.record !== false) saveStateToHistory();
    const config = getEffectiveDefaultBandConfig();
    const next = bands.value.filter((b) => !toRemove.includes(b.type));
    for (const type of toAdd) {
      const known = ALL_CONFIGURABLE_BANDS.find((b) => b.type === type) as { defaultHeight?: number } | undefined;
      const height =
        config[type]?.defaultHeight ??
        known?.defaultHeight ??
        (BAND_HEIGHT_CONSTANTS[type as keyof typeof BAND_HEIGHT_CONSTANTS] || 50);
      next.push({ type: type as BandType, height, elements: [] });
    }
    // Page Header, Column Header, Detail, Column Footer, Page Footer: always
    // in that order (a section turned on again goes back to its place)
    bands.value = sortBandsInPageOrder(next);
    // Band positions changed: what was selected by position is let go
    const selection = useSelectionStore();
    selection.selectedElement = null;
    selection.selectedElements = [];
    selection.selectedBandIndex = null;
    selection.editingElement = null;
    selection.lastClickedBandIndex = null;
    updateJrxml();
  }

  // Open a report: every part is set (missing ones get their new-report
  // value, so nothing is left from the report before), copies that share IDs
  // are repaired, and nothing is selected. The history starts empty, unless
  // keepHistory (applying edited JRXML is one undo step, recorded before).
  function loadReport(data: ReportData, options: { keepHistory?: boolean } = {}) {
    lockedSnapshot = null;
    const props = data.reportProperties ?? {};
    reportProperties.value = {
      ...newReportProperties(),
      ...props,
      // Every header / footer section has its limits: the template's own,
      // else the Default Settings'
      bandLimits: { ...getEffectiveDefaultBandLimits(), ...(props.bandLimits ?? {}) },
      // A new template numbers its Headings "1."; an opened one keeps its own
      // (none = "SECTION 1.", what templates used before)
      headingNumbers: data.reportProperties ? props.headingNumbers : { ...NEW_REPORT_HEADING_NUMBERING },
    } as ReportProperties;
    bands.value = sortBandsInPageOrder(Array.isArray(data.bands) && data.bands.length ? data.bands : newBands());
    ensureUniqueUuids(bands.value);
    ensureUniqueTableDatasets(bands.value);
    resetBoxPhotos(bands.value);
    cleanLegacyAutoDate(bands.value);
    unwrapLegacyCoverFrames(bands.value, reportProperties.value);
    const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
    const lastPage = Math.max(0, ...(detail?.elements ?? []).map((e: any) => e.pageIndex || 0));
    pageCount.value = Math.max(1, data.pageCount ?? props.pageCount ?? 0, lastPage + 1);
    reportFields.value = data.reportFields ?? [];
    reportParameters.value = data.reportParameters ?? [];
    subDatasets.value = data.subDatasets ?? [];
    // The user's own styles (a template keeps none): a table on a style the
    // user no longer has keeps its colours as changes of its own
    tableStyles.value = loadUserTableStyles();
    reconcileTableStyles(bands.value, tableStyles.value);
    reportVariables.value = data.reportVariables ?? [];
    reportGroups.value = data.reportGroups ?? [];
    jrxmlContent.value = data.jrxmlContent ?? "";
    if (!options.keepHistory) history.clear();
    refreshUndoRedo();
    useSelectionStore().reset();
  }

  // A new, empty report with no history
  function reset() {
    loadReport({});
  }

  // The report's properties as written to the JRXML. The report has one name,
  // the one in the header (the open file's): the name inside the file always
  // follows it, so the two can never differ (not even after an undo)
  function propertiesForJrxml(): ReportProperties & { pageCount: number } {
    const name = useFilesStore().currentFileName.trim();
    return {
      ...reportProperties.value,
      name: name || reportProperties.value.name,
      pageCount: totalPages.value,
    };
  }

  return {
    propertiesForJrxml,
    jrxmlContent,
    reportProperties,
    bands,
    pageCount,
    insertPages,
    normalEnd,
    reportFields,
    reportParameters,
    subDatasets,
    tableStyles,
    setTableStyles,
    refreshTableStyles,
    reportVariables,
    reportGroups,
    paperWidth,
    paperHeight,
    printableHeight,
    printableWidth,
    special,
    totalPages,
    historyStack: history.historyStack,
    workingState,
    restoreWorkingState,
    redoStack: history.redoStack,
    saveStateToHistory,
    readOnly,
    blockedChanges,
    undo,
    redo,
    canUndo,
    canRedo,
    userSteps,
    jrxmlVersion,
    bandTypes,
    setBandTypes,
    loadReport,
    fitBandsToPage,
    bandMaxHeight,
    sectionArea,
    updateJrxml,
    isWritingJrxml,
    reset,
  };
});
