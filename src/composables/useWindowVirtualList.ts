// A long list inside the page itself (the page scrolls, not a box of its
// own) that draws only the rows in view, with TanStack Virtual's window
// virtualizer (the same library and version as useVirtualList). Rows are
// measured once drawn, so a row a little taller than the estimate never
// makes the list jump. The list's distance from the top of the page is
// re-read as the page changes (scrollMargin).

import { onMounted, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import {
  Virtualizer,
  measureElement,
  observeWindowOffset,
  observeWindowRect,
  windowScroll,
  type VirtualItem,
} from "@tanstack/virtual-core";

export interface WindowVirtualListOptions {
  // The element the rows start in (its top is where row 0 is drawn)
  listElement: Ref<HTMLElement | null>;
  count: () => number;
  rowHeight: number;
  // Rows drawn beyond the visible ones, so scrolling never shows a gap
  overscan?: number;
}

const listTop = (element: HTMLElement | null): number =>
  element ? element.getBoundingClientRect().top + window.scrollY : 0;

export function useWindowVirtualList({ listElement, count, rowHeight, overscan = 8 }: WindowVirtualListOptions) {
  const items = shallowRef<VirtualItem[]>([]);
  const totalSize = ref(0);

  const refresh = (instance: Virtualizer<Window, Element>) => {
    items.value = instance.getVirtualItems();
    totalSize.value = instance.getTotalSize();
  };

  const virtualizer = new Virtualizer<Window, Element>({
    count: count(),
    getScrollElement: () => (typeof window === "undefined" ? null : window),
    estimateSize: () => rowHeight,
    overscan,
    scrollMargin: 0,
    scrollToFn: windowScroll,
    observeElementRect: observeWindowRect,
    observeElementOffset: observeWindowOffset,
    measureElement,
    onChange: refresh,
  });

  const update = () => {
    virtualizer.setOptions({ ...virtualizer.options, count: count(), scrollMargin: listTop(listElement.value) });
    virtualizer._willUpdate();
    refresh(virtualizer);
  };

  let cleanup: (() => void) | undefined;
  let resize: ResizeObserver | undefined;
  onMounted(() => {
    cleanup = virtualizer._didMount();
    update();
    // What sits above the list may change height (a section above loading)
    if (typeof ResizeObserver !== "undefined") {
      resize = new ResizeObserver(() => update());
      resize.observe(document.body);
    }
  });

  watch([listElement, count], update, { flush: "post" });

  onScopeDispose(() => {
    cleanup?.();
    resize?.disconnect();
  });

  // Measures a drawn row (pass as a function ref with data-index on the row)
  const measure = (element: Element | null) => {
    if (element) virtualizer.measureElement(element);
  };

  return { items, totalSize, measure, scrollMargin: () => virtualizer.options.scrollMargin };
}
