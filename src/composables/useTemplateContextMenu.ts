// Right-click on a template's row or card (Templates page): the same actions
// as its ⋯ menu / Actions buttons, run by TemplateMenu (Duplicate, and Delete
// for the tenant's own; asked first there). Open / Open in new tab / Copy link
// come from the row's data-cm-href (AppContextMenu); the row is found by its
// data-row-id
import type { Ref } from "vue";
import { useI18n } from "vue-i18n";
import { Copy, Trash2 } from "@lucide/vue";
import { useContextMenuScope } from "./useContextMenuScope";
import type { AppMenuItem } from "@/types/contextMenu";

interface NamedTemplate {
  id: string;
  name: string;
}
interface TemplateMenuRunner {
  run: (key: "open" | "duplicate" | "delete", template: NamedTemplate) => void;
}

export function useTemplateContextMenu(
  rootRef: Ref<HTMLElement | null>,
  templates: () => NamedTemplate[],
  menu: () => TemplateMenuRunner | null,
  kind: () => "default" | "server",
): void {
  const { t } = useI18n();
  useContextMenuScope(rootRef, (ctx) => {
    const template = templates().find((item) => item.id === ctx.rowId);
    const runner = menu();
    if (!template || !runner) return [];
    const items: AppMenuItem[] = [
      { id: "template-duplicate", label: t("home.menu.duplicate"), icon: Copy, run: () => runner.run("duplicate", template) },
    ];
    if (kind() === "server") {
      items.push({
        id: "template-delete",
        label: t("home.menu.delete"),
        icon: Trash2,
        danger: true,
        run: () => runner.run("delete", template),
      });
    }
    return items;
  });
}
