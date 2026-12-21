// When a right-click shows the browser's own menu instead of the app's
// (a copy of the CDP app's context-menu/nativeFallthrough.ts): only with
// Shift + right-click, inside `[data-cm-native]`, or on text selected outside
// a field. A text field gets the app's menu (its Edit section)

const OPT_OUT_SELECTOR = "[data-cm-native]";

export const TEXT_FIELD_SELECTOR =
  'input, textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';

// <input> types you type text into ("" = no type attribute: text)
const TEXT_INPUT_TYPES = new Set(["", "text", "search", "email", "url", "tel", "password", "number"]);

// A field holding text: text-like inputs, textareas, contenteditable
export function isTextFieldElement(el: HTMLElement): boolean {
  if (el.tagName === "INPUT") return TEXT_INPUT_TYPES.has(((el as HTMLInputElement).type ?? "").toLowerCase());
  return true;
}

// A text field the user can type into right now (not read-only / disabled)
export function isTypingFieldElement(el: HTMLElement): boolean {
  if (!isTextFieldElement(el)) return false;
  const control = el as HTMLInputElement;
  return control.readOnly !== true && control.disabled !== true;
}

// The text field right-clicked in, if any
export function findTextFieldElement(target: Element): HTMLElement | null {
  const field = target.closest<HTMLElement>(TEXT_FIELD_SELECTOR);
  return field && isTextFieldElement(field) ? field : null;
}

// True when the app's menu stays out of the way
export function shouldUseBrowserMenu(event: MouseEvent, selectionText: string): boolean {
  // A component already handled it (the designer's canvas menu)
  if (event.defaultPrevented) return true;
  // Shift + right-click: the way to the browser's menu (Inspect…)
  if (event.shiftKey) return true;
  if (!(event.target instanceof Element)) return true;
  if (event.target.closest(OPT_OUT_SELECTOR)) return true;
  // Inside a text field the Edit section handles copy / paste
  if (findTextFieldElement(event.target)) return false;
  // Text selected on the page (outside a field): the browser's Copy is right there
  if (selectionText.trim() !== "") return true;
  return false;
}
