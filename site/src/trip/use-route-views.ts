import { usePathname, useSearchParams } from "next/navigation";
import { type RefObject, useLayoutEffect, useRef } from "react";
import { isRouteView, routeViewOf, withRouteView } from "@/trip/route-views.helpers";
import { useFocusHandoff } from "@/trip/use-focus-handoff";

/** The open tab, read from the address, and the focus of what leaves under it: a closing panel
 * or a pressed Try again hands it to the tab now open, the tabs going with the routes (a new
 * search) to the routes. */
export function useRouteViews(routesRef: RefObject<HTMLElement | null>) {
  const pathname = usePathname();
  const view = routeViewOf(useSearchParams());
  const listRef = useRef<HTMLDivElement>(null);
  const selectedTab = () =>
    listRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ?? null;
  const goneRef = useFocusHandoff(() => selectedTab() ?? routesRef.current);
  // A panel closing under the focus (Back) turns inert a frame before it leaves the page, and the
  // browser may drop the focus meanwhile, so it moves to the tab now open at once.
  useLayoutEffect(() => {
    if (document.activeElement?.closest('[role="tabpanel"][inert]')) selectedTab()?.focus();
  });
  return {
    view,
    listRef,
    goneRef,
    // A tab is a page of its own for Back, written without asking the server for anything.
    select: (next: unknown) => {
      const current = new URLSearchParams(window.location.search);
      if (!isRouteView(next) || next === routeViewOf(current)) return;
      const query = withRouteView(current.toString(), next);
      window.history.pushState(null, "", query ? `${pathname}?${query}` : pathname);
    },
  };
}
