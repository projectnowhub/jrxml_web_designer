import type { ReportProperties, Band, DesignElement } from '../types';
import { BAND_CONSTANTS } from '@/constants/constants';
import { specialPageArea } from './specialPages';

/**
 * Validate whether an element exceeds the page boundaries
 * @param element The element to validate
 * @param band The Band that contains the element
 * @param bandIndex The index of the Band
 * @param bands The array of all Bands
 * @param reportProperties The report properties
 * @returns The validation result, including whether it is out of bounds and the type of overflow
 */
export function validateElementBounds(
  element: DesignElement,
  band: Band,
  bandIndex: number,
  bands: Band[],
  reportProperties: ReportProperties
): {
  isOutOfBounds: boolean;
  exceedsLeft: boolean;
  exceedsRight: boolean;
  exceedsBottom: boolean;
  exceedsTop: boolean;
  exceedsBandTop: boolean;
  exceedsBandBottom: boolean;
  exceedsBand: boolean;
  bandOffsetY: number;
} {
  // Where the section starts on the page (shown in messages only): the
  // sections before it, never the Background, which lies behind all of them
  let bandOffsetY = reportProperties.topMargin || 0;
  for (let i = 0; i < bandIndex; i++) {
    const before = bands[i];
    if (before && before.type !== 'background') bandOffsetY += before.height + BAND_CONSTANTS.SPACING;
  }

  // An element's place is relative to its section (on a Detail page, to that
  // page's Detail), and JasperReports refuses one reaching past its section:
  // inside the printable width, from the section's top to its bottom. The
  // sections themselves are kept within the page by ensureBandsFitPage, so
  // their sum isn't checked here (adding up every section, the Background and
  // the other Detail pages included, put every element "below the page")
  const availableWidth = reportProperties.pageWidth - (reportProperties.leftMargin || 0) - (reportProperties.rightMargin || 0);
  const exceedsLeft = element.x < 0;
  const exceedsRight = element.x + element.width > availableWidth;
  const exceedsBandTop = element.y < 0;
  const exceedsBandBottom = element.y + element.height > band.height;

  return {
    isOutOfBounds: exceedsLeft || exceedsRight || exceedsBandTop || exceedsBandBottom,
    exceedsLeft,
    exceedsRight,
    exceedsBottom: exceedsBandBottom,
    exceedsTop: exceedsBandTop,
    exceedsBandTop,
    exceedsBandBottom,
    exceedsBand: exceedsBandTop || exceedsBandBottom,
    bandOffsetY
  };
}

/**
 * Get all elements that are out of bounds
 * @param bands The array of all Bands
 * @param reportProperties The report properties
 * @returns A list of out-of-bounds elements, including element info and the type of overflow
 */
export function getOutOfBoundsElements(
  bands: Band[],
  reportProperties: ReportProperties
): Array<{
  bandIndex: number;
  elementIndex: number;
  element: DesignElement;
  exceedsLeft: boolean;
  exceedsRight: boolean;
  exceedsBottom: boolean;
  exceedsTop: boolean;
  exceedsBandTop: boolean;
  exceedsBandBottom: boolean;
  exceedsBand: boolean;
}> {
  const outOfBoundsElements: Array<{
    bandIndex: number;
    elementIndex: number;
    element: DesignElement;
    exceedsLeft: boolean;
    exceedsRight: boolean;
    exceedsBottom: boolean;
    exceedsTop: boolean;
    exceedsBandTop: boolean;
    exceedsBandBottom: boolean;
    exceedsBand: boolean;
  }> = [];

  bands.forEach((band, bandIndex) => {
    band.elements.forEach((element, elementIndex) => {
      // A cover or contents page: its items fit in the whole printable page.
      // The Background band (page border, watermark) lies behind the whole
      // printable area of every page, not stacked after the other sections
      const area =
        band.type === 'detail'
          ? specialPageArea(reportProperties, element.pageIndex)
          : band.type === 'background'
            ? {
                width: reportProperties.pageWidth - reportProperties.leftMargin - reportProperties.rightMargin,
                height: reportProperties.pageHeight - reportProperties.topMargin - reportProperties.bottomMargin,
              }
            : null;
      if (area) {
        const exceedsLeft = element.x < 0;
        const exceedsRight = element.x + element.width > area.width;
        const exceedsTop = element.y < 0;
        const exceedsBottom = element.y + element.height > area.height;
        if (exceedsLeft || exceedsRight || exceedsTop || exceedsBottom) {
          outOfBoundsElements.push({
            bandIndex,
            elementIndex,
            element,
            exceedsLeft,
            exceedsRight,
            exceedsBottom,
            exceedsTop,
            exceedsBandTop: exceedsTop,
            exceedsBandBottom: exceedsBottom,
            exceedsBand: exceedsTop || exceedsBottom,
          });
        }
        return;
      }
      const validation = validateElementBounds(element, band, bandIndex, bands, reportProperties);

      if (validation.isOutOfBounds) {
        outOfBoundsElements.push({
          bandIndex,
          elementIndex,
          element,
          exceedsLeft: validation.exceedsLeft,
          exceedsRight: validation.exceedsRight,
          exceedsBottom: validation.exceedsBottom,
          exceedsTop: validation.exceedsTop,
          exceedsBandTop: validation.exceedsBandTop,
          exceedsBandBottom: validation.exceedsBandBottom,
          exceedsBand: validation.exceedsBand
        });
      }
    });
  });

  return outOfBoundsElements;
}

/**
 * Check whether the report design is valid (all elements are within bounds)
 * @param bands The array of all Bands
 * @param reportProperties The report properties
 * @returns Whether the report design is valid
 */
export function isReportDesignValid(
  bands: Band[],
  reportProperties: ReportProperties
): boolean {
  const outOfBoundsElements = getOutOfBoundsElements(bands, reportProperties);
  return outOfBoundsElements.length === 0;
}

/**
 * Get the validation error messages for the report design
 * @param bands The array of all Bands
 * @param reportProperties The report properties
 * @returns An array of validation error messages
 */
export function getReportDesignValidationErrors(
  bands: Band[],
  reportProperties: ReportProperties
): string[] {
  const errors: string[] = [];
  const outOfBoundsElements = getOutOfBoundsElements(bands, reportProperties);

  // Calculate the total height of all Bands, accounting for the spacing between bands
  const totalBandsHeight = bands.reduce((total, band, index) => {
    return total + band.height + (index < bands.length - 1 ? BAND_CONSTANTS.SPACING : 0); // Add band spacing, except after the last band
  }, 0);
  const availableHeight = reportProperties.pageHeight - reportProperties.topMargin - reportProperties.bottomMargin;

  // Check whether the total height of the bands exceeds the page
  if (totalBandsHeight > availableHeight) {
    errors.push(`Invalid report design: the detail area, page/column headers and footers, and margins do not fit within the page height.`);
  }

  // Check each out-of-bounds element
  outOfBoundsElements.forEach(({ bandIndex, elementIndex, exceedsLeft, exceedsRight, exceedsBottom, exceedsTop, exceedsBandTop, exceedsBandBottom, exceedsBand }) => {
    if (bands[bandIndex]) {
      const bandName = bands[bandIndex].type;
      const elementInfo = `Element ${elementIndex + 1} in the ${bandName} band`;

      if (exceedsTop) {
        errors.push(`${elementInfo} exceeds the top boundary of the page`);
      }

      if (exceedsLeft) {
        errors.push(`${elementInfo} exceeds the left boundary of the ${bandName} band`);
      }

      if (exceedsRight) {
        errors.push(`${elementInfo} exceeds the right boundary of the ${bandName} band`);
      }

      if (exceedsBottom) {
        errors.push(`${elementInfo} exceeds the bottom boundary of the page`);
      }

      if (exceedsBandTop) {
        errors.push(`${elementInfo} exceeds the top boundary of the ${bandName} band`);
      }

      if (exceedsBandBottom) {
        errors.push(`${elementInfo} exceeds the bottom boundary of the ${bandName} band`);
      }

      if (exceedsBand) {
        errors.push(`${elementInfo} exceeds the boundary of the ${bandName} band`);
      }
    }
  });

  return errors;
}
