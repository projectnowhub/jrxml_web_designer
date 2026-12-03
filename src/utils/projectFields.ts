// Project details (Report Data) on the page. A text detail dragged onto the
// page is a Text element linked to the project's field (utils/projectValue.ts):
// the designer shows the field's name («Project Name»), the PDF the value of
// the project chosen when the report runs (a template has no project). A
// barcode never takes one (it holds a fixed code).

import type { DesignElement } from "@/types";
import { setImageCrop, setImageName } from "./elementUtils";
import { isPagination } from "./paginationPresets";
import { DATE_PROPERTY, DAY_FORMATS, getDateSetup, isDateElement } from "./dateElement";
import { isLocationElement, isLocationPart } from "./location/locationElement";
import { getProjectValueLink, isLinkableField, isProjectDateKey, linkProjectValue, setProjectValueLink } from "./projectValue";
import type { ProjectField } from "@/types/dataSource";

// Marks read here by name, not imported: the generator loads this module, and
// headingSync / the watermark module load the stores and the element registry
// A Heading's number part (headingSync.ts HEADING_NUMBER_PROPERTY)
const HEADING_NUMBER_MARK = "com.cdp.heading.number";
// The watermark (watermark/watermarkElement.ts WATERMARK_PROPERTY)
const WATERMARK_MARK = "com.cdp.watermark";
const hasMark = (element: DesignElement, name: string) => !!element.properties?.some((p) => p?.name === name);
export const isHeadingNumberPart = (element: DesignElement) => hasMark(element, HEADING_NUMBER_MARK);
const isWatermark = (element: DesignElement) => element.type === "image" && hasMark(element, WATERMARK_MARK);

// The project's whole location (a Location element) or one of its fields
export const isLocationField = (field: ProjectField) => field.type === "location" || field.key.startsWith("location.");

// Whether a project detail can be dropped onto an existing item: text details
// onto a text item (not a page number; a Date only takes the project's start or
// finish date, which it then shows in its look), an image (the logo) onto an
// image item, the location or one of its fields onto a Location (it changes
// the place). Never onto a barcode: it holds a fixed code, and a detail has no
// value until the report runs
export function canTakeProjectField(element: DesignElement, field: ProjectField): boolean {
  if (isLocationElement(element) || isLocationPart(element)) return isLocationField(field);
  if (field.type === "location") return false;
  // A Heading's number is counted by the designer (its title takes a detail)
  if (isHeadingNumberPart(element)) return false;
  // The watermark is drawn from its own setup
  if (isWatermark(element)) return false;
  if (element.type === "image") return field.type === "image";
  // A Date (e.g. a design's date) takes the project's start / finish date
  if (element.type === "textField" && isDateElement(element)) return isProjectDateKey(field.key);
  if (element.type === "textField") return field.type !== "image" && !isPagination(element);
  return false;
}

// Put a detail into a text or image item. An existing item keeps its place,
// size and look; only its content changes.
export function applyProjectValue(element: DesignElement, field: ProjectField, value: string): void {
  if (element.type === "image") {
    // A crop was for the previous picture
    setImageCrop(element, null);
    setImageName(element, field.label);
    // Same form as toImageExpression (services/imageService), not imported:
    // the generator reads this module and must not load the API client
    element.imageExpression = `"${value.replace(/"/g, "%22")}"`;
  } else if (element.type === "textField") {
    // A Date becomes the project's date, keeping its day look and words before
    if (isDateElement(element) && isProjectDateKey(field.key)) {
      const setup = getDateSetup(element);
      element.properties = (element.properties ?? []).filter((p) => p?.name !== DATE_PROPERTY);
      linkProjectValue(element, field, value);
      const link = getProjectValueLink(element);
      if (link) {
        setProjectValueLink(element, {
          ...link,
          ...(DAY_FORMATS.some((f) => f.id === setup.format) ? { format: setup.format } : {}),
          ...(setup.before.trim() ? { before: setup.before } : {}),
        });
      }
      return;
    }
    if (isLinkableField(field)) {
      // Linked: the designer shows the sample value, the PDF the run's project's
      linkProjectValue(element, field, value);
      return;
    }
    // Stored like typed text (the generator escapes it), as plain text: not
    // HTML, so "<" and "&" print as written and line breaks are kept
    element.markup = "none";
    element.expression = `"${value.replace(/\r\n|\r|\n/g, "\\n")}"`;
    // Long texts (introductions) grow downwards instead of being cut off
    if (field.type === "longText") element.textAdjust = "StretchHeight";
  }
}

// Size of a newly dropped project item
export function projectFieldSize(field: ProjectField): { width: number; height: number } {
  if (field.type === "image") return { width: 80, height: 80 };
  if (field.type === "longText") return { width: 420, height: 64 };
  return { width: 220, height: 20 };
}
