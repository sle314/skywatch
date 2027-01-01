// The route view's open tab lives in the address beside the trip (&view=graphs), never in the
// trip's settings, so it isn't kept, synced to the account or saved with a list.

const ROUTE_VIEWS = ["days", "graphs", "map", "trips", "compare"] as const;
export type RouteView = (typeof ROUTE_VIEWS)[number];

const VIEW_KEY = "view";

export const isRouteView = (value: unknown): value is RouteView =>
  ROUTE_VIEWS.some((view) => view === value);

/** The tab an address opens on: Days unless it names another. */
export function routeViewOf(params: Pick<URLSearchParams, "get">): RouteView {
  const view = params.get(VIEW_KEY);
  return isRouteView(view) ? view : "days";
}

/** `query` showing `view`, replacing any view it names; Days, the default, is left unwritten. */
export function withRouteView(query: string, view: RouteView): string {
  const params = new URLSearchParams(query);
  if (view === "days") params.delete(VIEW_KEY);
  else params.set(VIEW_KEY, view);
  return params.toString();
}

/** `params` with `returning` added when they name no view themselves: an address's own view wins
 * over the one a returning trip left on. */
export function withReturningView(params: URLSearchParams, returning: RouteView) {
  if (returning === "days" || params.has(VIEW_KEY)) return params;
  const next = new URLSearchParams(params);
  next.set(VIEW_KEY, returning);
  return next;
}

/** Whether trips are compared, the trip shown is a new one waiting for its places, and the trip
 * shown is being searched. */
export interface ComparingState {
  on: boolean;
  emptySelected: boolean;
  searching: boolean;
}

/** The tab open and whether the tabs show (`routeShown`: a route is found). Trips is forced open
 * while a new trip waits for its places, so its empty column is in sight, and shows the tabs then,
 * or while the trip shown is searched with it open, so its column is seen filling. */
export function openView(asked: RouteView, comparing: ComparingState, routeShown: boolean) {
  const view = comparing.emptySelected
    ? "trips"
    : asked === "trips" && !comparing.on
      ? "days"
      : asked;
  return {
    view,
    shown: routeShown || comparing.emptySelected || (view === "trips" && comparing.searching),
    onlyTrips: comparing.emptySelected,
  };
}

/** A view's tab, so focus can move to it once it opens. */
export const viewTabId = (view: RouteView) => `route-view-tab-${view}`;
