import { mediumDay, weekday } from "@/i18n/format";
import type { DayForecast } from "@/weather/types";
import type { ForecastState } from "@/weather/use-forecast";

/** The day shown for every city: the chosen one when it is among `dates`, else the first. */
export function compareViewView(dates: string[], chosen: string | null) {
  const index = Math.max(0, chosen ? dates.indexOf(chosen) : 0);
  const current = dates[index] ?? "";
  return {
    current,
    weekday: current && weekday(current),
    date: current && mediumDay(current),
    previous: dates[index - 1] ?? null,
    next: dates[index + 1] ?? null,
  };
}

export function cityDayView(state: ForecastState, date: string) {
  const day: DayForecast | null =
    state.status === "done" ? (state.value.find((entry) => entry.date === date) ?? null) : null;
  return {
    loading: state.status === "loading",
    failed: state.status === "failed",
    day,
    missing: state.status === "done" && !day,
  };
}
