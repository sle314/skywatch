import { useMemo } from "react";
import { hourStart } from "@/shared/clock";
import { useLoaded } from "@/shared/use-loaded";
import type { StopTimes } from "@/trip/days/timeline";
import { byStop, type Stop, stopsWithin, tripSpan } from "@/trip/stops/stops";
import { forecastDays, routeForecastKey, wholeLocalDates } from "@/weather/open-meteo.helpers";
import { loadRouteForecast, type RouteForecast } from "@/weather/route-forecast-store";
import type { TimedWeather } from "@/weather/types";

const NO_HOURS: TimedWeather[] = [];

/** The route's forecast for the stops reached, or left after a night, within the forecast's days,
 * and each stop's hours, which run a day past them either side (`wholeLocalDates`); nothing is
 * asked while `held`. `refresh` asks it all again, however recently it was asked, showing the forecast held until the
 * new one is in. */
export function useRouteForecast(
  stops: Stop[] | null,
  times: StopTimes | null,
  departure: number,
  now: Date,
  held = false,
) {
  const nowMs = now.getTime();
  const thisHour = hourStart(now);
  const arrivals = useMemo(
    () => times?.arrivals ?? stops?.map(() => thisHour) ?? [],
    [times, stops, thisHour],
  );
  const days = useMemo(
    () =>
      stops
        ? forecastDays(
            times ? tripSpan(departure, arrivals) : { from: thisHour, to: thisHour },
            nowMs,
          )
        : null,
    [stops, times, departure, arrivals, thisHour, nowMs],
  );
  const askedDays = days ? wholeLocalDates(days, nowMs) : null;
  const presence = useMemo(() => ({ arrivals, leaves: times?.leaves }), [arrivals, times]);
  // Stops reached and left before or beyond the forecast's days say so without being asked about.
  const asked = stops && days ? stopsWithin(stops, presence, days) : [];
  const forecastKey = askedDays && !held ? routeForecastKey(asked, askedDays) : null;
  const forecast = useLoaded<RouteForecast, "unavailable">(forecastKey, async (signal, fresh) => {
    const result = askedDays ? await loadRouteForecast(asked, askedDays, { signal, fresh }) : null;
    return result?.ok ? result : { ok: false, error: "unavailable" };
  });
  // Each stop's hours and zone once the forecast is in, for the rows and the graph alike.
  const loaded = forecast.status === "done" ? forecast.value : null;
  const weather = useMemo(
    () =>
      loaded && days
        ? {
            days,
            hours: byStop(presence, days, loaded.hours, NO_HOURS),
            zones: byStop(presence, days, loaded.zones, null),
          }
        : null,
    [loaded, days, presence],
  );
  return {
    forecast,
    weather,
    refresh: forecast.refresh,
    refreshing: forecast.refreshing,
  };
}
