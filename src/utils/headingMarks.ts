// The marks that make a box a Heading and a text a Sub-heading. Kept apart from
// contentsList.ts so specialPages.ts can read them (contentsList.ts imports
// specialPages.ts). Plain functions: nothing here uses the browser.

// On the Heading / Sub-heading presets, so the contents find them
export const SECTION_HEADING_PROPERTY = "com.cdp.sectionHeading";
export const SUB_HEADING_PROPERTY = "com.cdp.subHeading";

const marked = (el: { properties?: { name?: string }[] }, name: string) => !!el.properties?.some((p) => p?.name === name);

// A Heading (its box) or a Sub-heading
export const isHeadingElement = (el: { properties?: { name?: string }[] }): boolean =>
  marked(el, SECTION_HEADING_PROPERTY) || marked(el, SUB_HEADING_PROPERTY);
