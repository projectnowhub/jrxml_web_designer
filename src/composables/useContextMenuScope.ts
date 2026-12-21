// Gives an element (a list, a grid…) its own items in the app's right-click
// menu (AppContextMenu), like the CDP app's useContextMenuScope: the provider
// runs only on right-click. For long or virtual lists put `data-row-id` on the
// rows and read `ctx.rowId`, never a scope per row
import { onBeforeUnmount, watch, type Ref } from "vue";
import type { AppMenuProvider, AppMenuScope } from "@/types/contextMenu";

const scopes = new WeakMap<Element, AppMenuScope>();

// The scopes from the target outwards (nearest first)
export function contextMenuScopeChain(target: Element): AppMenuScope[] {
  const chain: AppMenuScope[] = [];
  for (let el: Element | null = target; el; el = el.parentElement) {
    const scope = scopes.get(el);
    if (scope) chain.push(scope);
  }
  return chain;
}

export function useContextMenuScope(
  elementRef: Ref<HTMLElement | null>,
  provider: AppMenuProvider,
  options: Omit<AppMenuScope, "provider"> = {},
): void {
  const stop = watch(
    elementRef,
    (el, old) => {
      if (old) scopes.delete(old);
      if (el) scopes.set(el, { provider, ...options });
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    stop();
    if (elementRef.value) scopes.delete(elementRef.value);
  });
}
