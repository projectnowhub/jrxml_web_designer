// The Edit section of the app's right-click menu in a text field (the CDP
// app's textFieldItems.ts): Undo / Redo / Cut / Copy / Paste / Select all.
// The menu never takes the focus, so the field keeps its cursor and selection;
// edits use execCommand, so the field's own undo and Vue's input events work
import { ClipboardPaste, Copy, Redo2, Scissors, TextSelect, Undo2 } from "@lucide/vue";
import type { AppMenuItem } from "@/types/contextMenu";
import { keyLabel } from "@/utils/helpDocs";
import { isTypingFieldElement } from "./menuFallthrough";

type Translate = (key: string) => string;

function selectedFieldText(field: HTMLElement): string {
  if (field.tagName === "INPUT" || field.tagName === "TEXTAREA") {
    const control = field as HTMLInputElement | HTMLTextAreaElement;
    // number / email inputs have no selection: their whole value is what to copy
    if (control.selectionStart === null || control.selectionEnd === null) return control.value;
    return control.value.slice(control.selectionStart, control.selectionEnd);
  }
  const selection = window.getSelection();
  return selection && field.contains(selection.anchorNode) ? selection.toString() : "";
}

function runCommand(field: HTMLElement, command: string, value?: string): void {
  field.focus({ preventScroll: true });
  document.execCommand(command, false, value);
}

export function textFieldMenuItems(field: HTMLElement, t: Translate): AppMenuItem[] {
  const editable = isTypingFieldElement(field);
  const hasSelection = selectedFieldText(field) !== "";
  const mod = keyLabel("Mod");
  const items: AppMenuItem[] = [];
  if (editable) {
    items.push(
      { id: "field-undo", label: t("appContextMenu.undo"), icon: Undo2, keys: `${mod}+Z`, run: () => runCommand(field, "undo") },
      { id: "field-redo", label: t("appContextMenu.redo"), icon: Redo2, keys: `${mod}+Y`, run: () => runCommand(field, "redo") },
      {
        id: "field-cut",
        label: t("appContextMenu.cut"),
        icon: Scissors,
        keys: `${mod}+X`,
        disabled: !hasSelection,
        run: () => {
          void navigator.clipboard?.writeText(selectedFieldText(field)).catch(() => undefined);
          runCommand(field, "delete");
        },
      },
    );
  }
  items.push({
    id: "field-copy",
    label: t("appContextMenu.copy"),
    icon: Copy,
    keys: `${mod}+C`,
    disabled: !hasSelection,
    run: () => {
      void navigator.clipboard?.writeText(selectedFieldText(field)).catch(() => undefined);
    },
  });
  if (editable) {
    items.push({
      id: "field-paste",
      label: t("appContextMenu.paste"),
      icon: ClipboardPaste,
      keys: `${mod}+V`,
      run: () => {
        // The browser may refuse the page reading the clipboard: then nothing happens
        void navigator.clipboard
          ?.readText()
          .then((text) => runCommand(field, "insertText", text))
          .catch(() => undefined);
      },
    });
  }
  items.push({
    id: "field-select-all",
    label: t("appContextMenu.selectAll"),
    icon: TextSelect,
    keys: `${mod}+A`,
    run: () => {
      if (field.tagName === "INPUT" || field.tagName === "TEXTAREA") {
        field.focus({ preventScroll: true });
        (field as HTMLInputElement).select();
      } else runCommand(field, "selectAll");
    },
  });
  return items;
}
