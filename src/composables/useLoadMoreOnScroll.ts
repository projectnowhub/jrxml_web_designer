// Loads the next page of a list when an invisible marker at its end comes
// near the screen. When the rows loaded so far don't fill the screen, the
// marker is still in view after the page arrives, so it asks again, and
// again, until the screen is full or there is nothing more (no "is there a
// scrollbar?" check needed; a window made taller or zoomed out works too).

import { onBeforeUnmount, watch, type Ref } from "vue";

export interface LoadMoreOptions {
  marker: Ref<HTMLElement | null>;
  hasMore: () => boolean;
  loading: () => boolean;
  loadMore: () => void;
  // How far before the screen's bottom the next page is asked for
  margin?: number;
}

export function useLoadMoreOnScroll({ marker, hasMore, loading, loadMore, margin = 400 }: LoadMoreOptions) {
  let observer: IntersectionObserver | undefined;
  let inView = false;

  const check = () => {
    if (inView && hasMore() && !loading()) loadMore();
  };

  const watchMarker = (element: HTMLElement | null) => {
    observer?.disconnect();
    inView = false;
    if (!element || typeof IntersectionObserver === "undefined") return;
    observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? false;
        check();
      },
      { rootMargin: `0px 0px ${margin}px 0px` },
    );
    observer.observe(element);
  };

  watch(marker, watchMarker, { immediate: true, flush: "post" });
  // A page arrived (or more became available): once it is drawn, ask again
  // when the marker is still near the screen (measured, not the observer's
  // last answer, which may not have caught up yet)
  watch(
    [loading, hasMore],
    () =>
      requestAnimationFrame(() => {
        const element = marker.value;
        if (!element) return;
        inView = element.getBoundingClientRect().top < window.innerHeight + margin;
        check();
      }),
    { flush: "post" },
  );

  onBeforeUnmount(() => observer?.disconnect());
}
