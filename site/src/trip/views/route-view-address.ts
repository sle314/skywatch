import { isRouteView, routeViewOf, withRouteView } from "@/trip/views/route-views.helpers";

/** Opens `view` as a page of its own for Back, written without asking the server for anything. */
export function pushRouteView(pathname: string, next: unknown) {
  const current = new URLSearchParams(window.location.search);
  if (!isRouteView(next) || next === routeViewOf(current)) return;
  const query = withRouteView(current.toString(), next);
  window.history.pushState(null, "", query ? `${pathname}?${query}` : pathname);
}
