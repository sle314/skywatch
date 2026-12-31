import { use, useEffect, useMemo } from "react";
import { browser } from "react-dom";
import { ferrySpans } from "@/routing/geometry";
import { hourStart } from "@/shared/clock";
import { useClock } from "@/shared/use-clock";
import { useStore } from "@/shared/use-store";
import { departureInstant, nextFullHour } from "@/trip/address/trip-url";
import { useKeptTrip } from "@/trip/address/use-kept-trip";
import { useTripAddress } from "@/trip/address/use-trip-address";
import { breaksStore } from "@/trip/days/breaks-store";
import type { StripText } from "@/trip/days/day-strip.helpers";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";
import { useSpreadMemo } from "@/trip/days/use-day-spread";
import type { GraphText } from "@/trip/graph/route-graph.helpers";
import { useAskHeights } from "@/trip/graph/use-ask-heights";
import type { MapText } from "@/trip/map/route-map.helpers";
import { placesOf, samePlaces } from "@/trip/places/trip-places.helpers";
import { useTripPlaces } from "@/trip/places/use-trip-places";
import type { SummaryText } from "@/trip/settings/trip-summary.helpers";
import type { PictureText } from "@/trip/share/day-picture.helpers";
import { filledZones } from "@/trip/stops/stop-rows.helpers";
import { useRouteForecast } from "@/trip/stops/use-route-forecast";
import { useRouteStops } from "@/trip/stops/use-route-stops";
import { preferencesSync } from "@/trip/sync/preferences-sync";
import type { RouteCompareText } from "@/trip/views/route-compare.helpers";
import type { StatusText } from "@/trip/views/route-status.helpers";
import { highlightsStore } from "@/weather/highlights-store";

export type WorkspaceText = GraphText &
  SummaryText &
  StripText &
  MapText &
  StatusText &
  RouteCompareText &
  PictureText;

/** The trip every section of the route view reads: its address and the places being chosen, the
 * route found and its stops, when each is reached, and their forecast. */
export function useTripCore(t: WorkspaceText) {
  // The departure defaults to the next hour where the viewer is, so only the browser can render.
  use(browser("The departure time defaults to the next hour in the viewer's time zone."));
  // Moves on each hour, so the default departure on a page left open isn't in the past.
  const now = useClock("hour");
  // The address's trip, or the kept one while the view brings it back; parsed once per address, so
  // the places keep their identity for the memos below.
  const { settings, waiting, forget, clash } = useKeptTrip();
  const depart = settings.depart ?? nextFullHour(now);
  // Places being chosen; routes are found only for the ones in the address, which "Find routes"
  // or a shared link sets.
  const addressPlaces = placesOf(settings);
  const places = useTripPlaces(waiting ?? settings, t);
  const { draft } = places;
  const changed = !samePlaces(draft, addressPlaces);

  const address = useTripAddress(settings);
  const { spacing, timed: shownTimed, drive: shownDrive, nights, leaveAt } = address.shown;
  const { timed } = settings;

  // The hours as shown, so a day's hours edit moves the stops at once, as a night does.
  const askHeights = useAskHeights();
  const stopsFound = useRouteStops(settings, shownDrive, nights, { askHeights });
  const { route, placed } = stopsFound;
  const stops = placed?.stops ?? null;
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
  const spreadMemo = useSpreadMemo(addressPlaces);
  const {
    forecast,
    weather,
    refresh: refreshForecast,
    refreshing,
  } = useRouteForecast(stops, times, departure, now, spreadMemo.landing);
  const stopZones = useMemo(
    () => (stops ? filledZones(stops, weather?.zones).map((zone) => zone ?? undefined) : []),
    [stops, weather?.zones],
  );
  // The weather to point out along the way, kept in the browser and, signed in, the account.
  const ticked = useStore(highlightsStore);
  useEffect(() => preferencesSync.start(), []);

  return {
    now,
    thisHour: hourStart(now),
    settings,
    waiting,
    forget,
    clash,
    depart,
    addressPlaces,
    places,
    draft,
    changed,
    address,
    go: address.go,
    spacing,
    shownTimed,
    shownDrive,
    nights,
    leaveAt,
    timed,
    ...stopsFound,
    stops,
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
    spreadMemo,
  };
}

export type TripCore = ReturnType<typeof useTripCore>;
