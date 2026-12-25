import { hourStart } from "@/shared/clock";
import { useLoaded } from "@/shared/use-loaded";
import { hoursByStop, type Stop, stopsWithin, tripSpan } from "@/trip/stops";
import type { StopTimes } from "@/trip/timeline";
import { forecastDays, routeForecastKey } from "@/weather/open-meteo.helpers";
import { loadRouteForecast } from "@/weather/route-forecast-store";
import type { TimedWeather } from "@/weather/types";

/** The route's forecast for the stops reached within the forecast's days, and each stop's hours. */
export function useRouteForecast(
  stops: Stop[] | null,
  times: StopTimes | null,
  departure: number,
  now: Date,
) {
  const thisHour = hourStart(now);
  const arrivals = times?.arrivals ?? stops?.map(() => thisHour) ?? [];
  const days = stops
    ? forecastDays(
        times ? tripSpan(departure, arrivals) : { from: thisHour, to: thisHour },
        now.getTime(),
      )
    : null;
  // Stops reached before or beyond the forecast's days say so without being asked about.
  const asked = stops && days ? stopsWithin(stops, arrivals, days) : [];
  const forecastKey = days ? routeForecastKey(asked, days) : null;
  const forecast = useLoaded<TimedWeather[][], "unavailable">(forecastKey, async (signal) => {
    const result = days ? await loadRouteForecast(asked, days, { signal }) : null;
    return result?.ok ? result : { ok: false, error: "unavailable" };
  });
  // Each stop's hours once the forecast is in, for the rows and the graph alike.
  const weather =
    forecast.status === "done" && days
      ? { days, hours: hoursByStop(arrivals, days, forecast.value) }
      : null;
  return { forecast, weather };
}
