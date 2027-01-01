import { usePathname, useSearchParams } from "next/navigation";
import { type RefObject, useLayoutEffect, useRef } from "react";
import { useFocusHandoff } from "@/trip/use-focus-handoff";
import { notesForView, type statusNotes } from "@/trip/views/route-status.helpers";
import { pushRouteView } from "@/trip/views/route-view-address";
import { type ComparingState, openView, routeViewOf } from "@/trip/views/route-views.helpers";

/** The open tab, read from the address, the status notes that concern it, and the focus of what
 * leaves under it: a closing panel or a pressed Try again hands it to the tab now open, the tabs
 * going with the routes (a new search) to the routes. */
export function useRouteViews(
  routesRef: RefObject<HTMLElement | null>,
  status: ReturnType<typeof statusNotes>,
  { shown, comparing }: { shown: boolean; comparing: ComparingState },
) {
  const pathname = usePathname();
  const open = openView(routeViewOf(useSearchParams()), comparing, shown);
  const { view } = open;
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
    shown: open.shown,
    onlyTrips: open.onlyTrips,
    comparing: comparing.on,
    view,
    notes: notesForView(status, view),
    listRef,
    goneRef,
    select: (next: unknown) => pushRouteView(pathname, next),
  };
}
