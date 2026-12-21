// The app's own right-click menu (components/common/AppContextMenu.vue), the
// CDP app's context menu engine in Vue: sections of items, nearest first
import type { Component } from "vue";

// One item of the menu
export interface AppMenuItem {
  // Same id in a nearer section replaces the outer one ("open")
  id: string;
  label: string;
  icon?: Component;
  // Keys shown on the right ("Ctrl+C")
  keys?: string;
  // Red all the time (deleting)
  danger?: boolean;
  disabled?: boolean;
  run: () => void;
}

// A titled block of items (a divider between blocks)
export interface AppMenuSection {
  title?: string;
  items: AppMenuItem[];
}

// What a scope's provider is handed when the menu opens
export interface AppMenuContext {
  // The element right-clicked
  target: Element;
  // `data-row-id` of the nearest row / card, if any
  rowId: string | undefined;
  // `data-cm-href` (an in-app path) of the nearest navigating element, if any
  navHref: string | undefined;
  // The text field right-clicked in, if any
  field: HTMLElement | null;
}

// Gives a scope's items; runs only on right-click
export type AppMenuProvider = (ctx: AppMenuContext) => AppMenuItem[];

// A scope registered on an element (useContextMenuScope)
export interface AppMenuScope {
  provider: AppMenuProvider;
  // The section's heading (else the nearest `data-cm-title`)
  title?: (ctx: AppMenuContext) => string | undefined;
}
