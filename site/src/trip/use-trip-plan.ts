import { useMemo } from "react";
import { ferrySpans } from "@/routing/geometry";
import { useStore } from "@/shared/use-store";
import {
  departureInstant,
  nextFullHour,
  type TripNight,
  type TripSettings,
} from "@/trip/address/trip-url";
import { breaksStore } from "@/trip/days/breaks-store";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";
import { filledZones } from "@/trip/stops/stop-rows.helpers";
import { useRouteForecast } from "@/trip/stops/use-route-forecast";
import { useRouteStops } from "@/trip/stops/use-route-stops";
import { highlightsStore } from "@/weather/highlights-store";

/** A trip's routes, stops, the times each is reached and their forecast: what the route view
 * shows of one trip, and what each compared trip runs of its own. Routes are asked only when
 * `searchable`, heights only when `askHeights`; `held` keeps the forecast shown while places
 * waiting for Find routes land. */
export function useTripPlan(
  settings: TripSettings,
  {
    drive,
    nights,
    leaveAt,
    now,
    askHeights,
    held,
    searchable,
  }: {
    drive: number[];
    nights: TripNight[];
    leaveAt: readonly (string | null)[];
    now: Date;
    askHeights: boolean;
    held: boolean;
    searchable: boolean;
  },
) {
  const { timed } = settings;
  const stopsFound = useRouteStops(settings, drive, nights, { askHeights, searchable });
  const { route, placed } = stopsFound;
  const stops = placed?.stops ?? null;
  const depart = settings.depart ?? nextFullHour(now);
  const departure = departureInstant(depart) ?? now.getTime();
  const breaks = useStore(breaksStore);
  const timeline = useMemo(
    () =>
      placed && route
        ? dayTimeline(
            placed.stops,
            placed.overnights,
            ferrySpans(route.points, route.ferries),
            breaks,
          )
        : [],
    [placed, route, breaks],
  );
  // Without a departure there are no arrival hours: the graph shows every stop's weather now.
  const times = useMemo(
    () => (timed ? stopTimes(timeline, departure, leaveAt) : null),
    [timed, timeline, departure, leaveAt],
  );
  // The viewer's clock: the times set are read on it, and it stands in for a stop's own zone
  // until the forecast tells that.
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const {
    forecast,
    weather,
    refresh: refreshForecast,
    refreshing,
  } = useRouteForecast(stops, times, departure, now, held);
  const stopZones = useMemo(
    () => (stops ? filledZones(stops, weather?.zones).map((zone) => zone ?? undefined) : []),
    [stops, weather?.zones],
  );
  // The weather to point out along the way, kept in the browser and, signed in, the account.
  const ticked = useStore(highlightsStore);

  return {
    ...stopsFound,
    stops,
    depart,
    departure,
    timeline,
    breaks,
    times,
    timeZone,
    forecast,
    weather,
    refreshForecast,
    refreshing,
    stopZones,
    ticked,
  };
}

export type TripPlan = ReturnType<typeof useTripPlan>;
