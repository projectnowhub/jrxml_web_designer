// The user's saved table styles ("My styles"): looks saved from a table to
// reuse on other tables, in every template. They belong to the user, not to a
// template: kept in this browser with the Default Settings and saved with the
// user's account (stores/userSettings.ts, `tableStyles` in the settings JSON).
// A template only names the style a table uses (its binding's `theme`) and
// keeps the table's look (`look`), so it prints the same without the list.
import { TABLE_STYLES_STORAGE_KEY } from "@/constants/constants";
import { isBuiltinTheme, normalizeLook, parseSavedTableStyles } from "@/utils/table/tableThemes";
import type { Band, CustomTableElement, FrameElement, TableElement } from "@/types";
import type { SavedTableStyle, TableLook } from "@/types/dataSource";

interface StyleHolder {
  theme?: string;
  look?: TableLook;
  customized?: boolean;
}

export function loadUserTableStyles(): SavedTableStyle[] {
  try {
    return parseSavedTableStyles(localStorage.getItem(TABLE_STYLES_STORAGE_KEY));
  } catch {
    return [];
  }
}

// Keeps the list in this browser (the caller tells the settings store, which
// saves it with the account)
export function storeUserTableStyles(styles: SavedTableStyle[]): void {
  try {
    if (styles.length) localStorage.setItem(TABLE_STYLES_STORAGE_KEY, JSON.stringify(styles));
    else localStorage.removeItem(TABLE_STYLES_STORAGE_KEY);
  } catch {
    // Storage blocked: the list lives until the page is left
  }
}

// Every table's style holder: data tables' bindings and typed tables' setups,
// in boxes too
function styleHolders(bands: Band[]): StyleHolder[] {
  const holders: StyleHolder[] = [];
  const visit = (el: unknown) => {
    const item = el as { type?: string };
    if (item.type === "table" && (item as TableElement).binding) holders.push((item as TableElement).binding!);
    else if (item.type === "customTable" && (item as CustomTableElement).table) holders.push((item as CustomTableElement).table);
    else if (item.type === "frame") (item as FrameElement).elements?.forEach(visit);
  };
  bands.forEach((band) => band.elements?.forEach(visit));
  return holders;
}

const copyLook = (look: TableLook): TableLook => ({ ...look, rowColors: [...look.rowColors] });

// A template opened with the user's styles: a table on one of them takes the
// style's look as it is now (it may have been changed in Default Settings); a
// table on a style the user no longer has (deleted, or another user's) keeps
// its colours as changes of its own, never as a new style. Returns whether
// anything changed.
export function reconcileTableStyles(bands: Band[], styles: SavedTableStyle[]): boolean {
  let changed = false;
  for (const holder of styleHolders(bands)) {
    const theme = holder.theme;
    if (!theme || isBuiltinTheme(theme)) continue;
    const style = styles.find((s) => s.id === theme);
    if (!style) {
      if (!holder.customized) {
        holder.customized = true;
        if (holder.look) holder.look = normalizeLook(holder.look);
        changed = true;
      }
      continue;
    }
    if (!holder.customized && JSON.stringify(holder.look) !== JSON.stringify(style.look)) {
      holder.look = copyLook(style.look);
      changed = true;
    }
  }
  return changed;
}
