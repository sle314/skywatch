// The route view's open tab lives in the address beside the trip (&view=graphs), never in the
// trip's settings, so it isn't kept, synced to the account or saved with a list.

const ROUTE_VIEWS = ["days", "graphs", "map", "compare"] as const;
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
