import { useMemo } from "react";
import type { RoutePoint } from "@/routing/types";
import type { StopTimes, TimelineStop } from "@/trip/days/timeline";
import { FULL_FRAME, type GraphFrame } from "@/trip/graph/graph-layout.helpers";
import { type GraphText, routeGraph, routeGraphNow } from "@/trip/graph/route-graph.helpers";
import type { Stop } from "@/trip/stops/stops";
import type { Highlight } from "@/weather/highlights";
import type { Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

interface GraphTrip {
  stops: Stop[] | null;
  weather: { days: Span; hours: TimedWeather[][] } | null;
  /** Null without a departure: the graph then shows every stop's weather now. */
  times: StopTimes | null;
  timeline: TimelineStop[];
  stopZones: (string | undefined)[];
  timeZone: string;
  road: RoutePoint[] | null;
  thisHour: number;
  ticked: readonly Highlight[];
}

/** The graphs' drawing for any frame, and whether there is anything to draw. */
export function useGraphDraw(
  { stops, weather, times, timeline, stopZones, timeZone, road, thisHour, ticked }: GraphTrip,
  t: GraphText,
) {
  // One function per change of what it draws, so the graph's own memo holds between renders.
  const drawGraph = useMemo(
    () =>
      stops && weather
        ? (frame: GraphFrame) =>
            times
              ? routeGraph(
                  stops,
                  timeline,
                  times,
                  weather,
                  t,
                  // Its days by the start's clock, each stop's time by its own.
                  stopZones[0] ?? timeZone,
                  road ?? [],
                  stopZones,
                  frame,
                  ticked,
                )
              : routeGraphNow(stops, thisHour, weather, t, timeZone, road ?? [], frame)
        : null,
    [stops, weather, times, timeline, t, stopZones, timeZone, road, thisHour, ticked],
  );
  const graphDrawn = useMemo(() => drawGraph?.(FULL_FRAME) != null, [drawGraph]);
  return { drawGraph, graphDrawn };
}
