import type { TripListDraft } from "@/trip/save-list/trip-list-draft";
import { routeCards } from "@/trip/trip-workspace.helpers";
import type { TripControls } from "@/trip/use-trip-controls";
import type { TripCore, WorkspaceText } from "@/trip/use-trip-core";

/** The tools beside the routes: the routes found, advice on when to leave, asking the forecast
 * again, and saving the route. */
export function toolsSection(
  core: TripCore,
  controls: TripControls,
  list: TripListDraft,
  t: WorkspaceText,
) {
  const { routes, stops, timed } = core;
  const { ready, current } = controls;
  return {
    routesRef: controls.routesRef,
    actionsRef: controls.routesGoneRef,
    routes: {
      idleNote: routes.status === "idle" ? t(ready ? "trip.notSearched" : "trip.needPlaces") : null,
      loading: routes.status === "loading",
      error: routes.status === "failed" ? t(`trip.${routes.error}`) : null,
      // Only a planner that didn't answer may answer on a second try.
      retryable: routes.status === "failed" && routes.error === "unavailable",
      retry: routes.retry,
      found: controls.routesFound,
      cards: routeCards(core.found, core.selected, t),
      select: (index: number) => core.go({ ...current, route: index }),
    },
    advice: stops
      ? {
          stops,
          timeline: core.timeline,
          leaveAt: core.leaveAt,
          departure: timed ? core.departure : null,
          now: core.now.getTime(),
          timeZone: core.timeZone,
          leave: controls.leave,
        }
      : null,
    refresh: {
      run: core.refreshForecast,
      busy: core.refreshing || core.forecast.status === "loading",
    },
    list,
  };
}
