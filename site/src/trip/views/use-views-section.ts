import type { TripColumns } from "@/trip/comparison/use-trip-columns";
import { useGraphDraw } from "@/trip/graph/use-graph-draw";
import { routeMapView } from "@/trip/map/route-map.helpers";
import type { TripListDraft } from "@/trip/save-list/trip-list-draft";
import { highlightOptions } from "@/trip/stops/highlight-view.helpers";
import { useHeldHighlights } from "@/trip/stops/use-held-highlights";
import type { TownOpener } from "@/trip/stops/use-town-opening";
import type { TripDays } from "@/trip/stops/use-trip-days";
import type { TripControls } from "@/trip/use-trip-controls";
import type { TripCore, WorkspaceText } from "@/trip/use-trip-core";
import { statusNotes } from "@/trip/views/route-status.helpers";
import { useRouteCompare } from "@/trip/views/use-route-compare";
import { highlightsStore } from "@/weather/highlights-store";

/** The route's views (Days, Graphs, Map, Trips, Cities), the highlight ticks over them, and the
 * notes on what is still loading or failed or can be undone. */
export function useViewsSection(
  core: TripCore,
  { rows }: TripDays,
  controls: TripControls,
  list: TripListDraft,
  { openTown }: TownOpener,
  { comparing, emptySelected, undoNote }: TripColumns,
  t: WorkspaceText,
) {
  const { stops, weather, times, timeline, stopZones, timeZone, road, thisHour, ticked } = core;
  const { towns, forecast, heights, route, routes } = core;
  const { drawGraph, graphDrawn } = useGraphDraw(
    { stops, weather, times, timeline, stopZones, timeZone, road, thisHour, ticked },
    t,
  );
  const showsHighlights = useHeldHighlights({
    townsLoading: towns.status === "loading",
    forecastStatus: forecast.status,
    rows,
    hasStops: stops !== null,
    hasRoute: route !== null,
    timed: core.timed,
  });
  const compare = useRouteCompare(
    list,
    core.now,
    {
      stops,
      status: forecast.status,
      hours: weather?.hours ?? null,
      zones: stopZones,
      timeZone,
    },
    t,
  );
  return {
    shown: route !== null,
    comparing: { on: comparing, emptySelected, searching: routes.status === "loading" },
    undoNote,
    highlights: showsHighlights
      ? { options: highlightOptions(ticked, t), toggle: highlightsStore.toggle }
      : null,
    status: statusNotes({ towns, forecast, heights }, t),
    // Nothing drawn, nothing on its way and the forecast not failed: it holds none of the trip's
    // days. The stops being found count as the forecast on its way.
    graphNoForecast:
      !graphDrawn &&
      towns.status !== "loading" &&
      forecast.status !== "loading" &&
      forecast.status !== "failed",
    graph: drawGraph,
    // The answer's own array, so the map refits only on a new search.
    map: routeMapView(
      {
        found: routes.status === "done" ? routes.value : null,
        selected: core.selected,
        stops,
        rows,
        overnights: core.placed?.overnights ?? [],
        spacingKm: core.settings.spacing,
        forecastFailed: forecast.status === "failed",
        openTown,
      },
      t,
    ),
    compare,
    routesRef: controls.routesRef,
  };
}
