import { useMemo, useState } from "react";
import { useLoaded } from "@/shared/use-loaded";
import { type AdviceText, adviceView, departureAdvice } from "@/trip/departure-advice.helpers";
import type { Stop } from "@/trip/stops";
import type { TimelineStop } from "@/trip/timeline";
import { allForecastDays, routeForecastKey } from "@/weather/open-meteo.helpers";
import { loadRouteForecast } from "@/weather/route-forecast-store";
import type { TimedWeather } from "@/weather/types";

/** The trip the advice is for. */
export interface DepartureAdviceTrip {
  stops: Stop[];
  timeline: TimelineStop[];
  /** The time of day each day from day 2 leaves at, null for the departure's. */
  leaveAt: (string | null)[];
  /** The departure set, or null for a trip without one. */
  departure: number | null;
  /** The clock, ticking each hour: it picks the forecast's days. */
  now: number;
  /** The viewer's time zone, the advice's times are told in. */
  timeZone: string;
  /** Sets the departure to the instant chosen. */
  leave: (at: number) => void;
}

// One empty list for every trip without leaving times, so the advice isn't worked out again on
// each render.
const NO_LEAVE: (string | null)[] = [];

/** Compares departures over the whole forecast once asked: every stop's 16 days are a large load
 * (cached like the trip's own), so nothing is fetched until then. */
export function useDepartureAdvice(trip: DepartureAdviceTrip | null, t: AdviceText) {
  // What was asked and when: the hourly clock can lag the press by most of an hour, in which a
  // departure set can pass.
  const [asked, setAsked] = useState<{ key: string; at: number } | null>(null);
  const days = trip ? allForecastDays(trip.now) : null;
  const key = trip && days ? routeForecastKey(trip.stops, days) : null;
  // Another route, spacing or forecast day is a new question, asked again with the button,
  // even on coming back to this one.
  if (asked !== null && asked.key !== key) setAsked(null);
  const shownKey = key !== null && asked?.key === key ? key : null;
  const forecast = useLoaded<TimedWeather[][], "unavailable">(shownKey, async (signal) => {
    const result = trip && days ? await loadRouteForecast(trip.stops, days, { signal }) : null;
    return result?.ok ? result : { ok: false, error: "unavailable" };
  });

  const hours = forecast.status === "done" ? forecast.value : null;
  const timeline = trip?.timeline ?? null;
  const departure = trip?.departure ?? null;
  const leaveAt = trip?.leaveAt ?? NO_LEAVE;
  const now = trip && asked ? Math.max(trip.now, asked.at) : null;
  const advice = useMemo(
    () =>
      hours && timeline && now !== null
        ? departureAdvice({ timeline, hours, departure, now, leaveAt })
        : null,
    [hours, timeline, departure, leaveAt, now],
  );

  const ask = () => setAsked(key === null ? null : { key, at: Date.now() });
  return {
    asked: shownKey !== null,
    ask,
    /** Closes the advice; asking again reuses the forecast already fetched. */
    hide: () => setAsked(null),
    loading: forecast.status === "loading",
    failed: forecast.status === "failed",
    retry: () => {
      ask();
      forecast.retry();
    },
    view: advice ? adviceView(advice, t, trip?.timeZone) : null,
    // Once a departure is chosen the advice gives way to the trip; asking again reuses the
    // forecast already fetched.
    leave: (at: number) => {
      setAsked(null);
      trip?.leave(at);
    },
  };
}
