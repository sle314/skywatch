import { hasDays } from "@/cities/city-lists";
import type { ListCity } from "@/cities/list-validation";
import type { Translate } from "@/i18n";
import { laterDate, mediumDay, weekday, weekdayDate } from "@/i18n/format";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { DayForecast } from "@/weather/types";
import type { ForecastState } from "@/weather/use-forecast";

export type CityDayText = Translate<"forecast.dayLabel" | "forecast.dayBeyond">;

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

/** "Day 3 · Mon, Dec 21" for the place visited `day` days after the stepper's `date`. */
const dayLabel = (date: string, day: number, t: CityDayText) =>
  t("forecast.dayLabel", { number: day + 1, date: weekdayDate(laterDate(date, day)) });

/** The days a place can be set to: the forecast's, plus its own when it lies past them. */
export function dayOptions(date: string, own: number, t: CityDayText) {
  const days = Array.from({ length: MAX_FORECAST_DAYS }, (_, day) => day);
  if (own >= MAX_FORECAST_DAYS) days.push(own);
  return days.map((day) => ({ value: String(day), label: dayLabel(date, day, t) }));
}

/** Whether each place shows the day it is visited on: once any has one, or when asked to. */
export const daysShown = (cities: ListCity[], chosen: boolean) => chosen || hasDays(cities);

/** One place's row: its forecast for the stepper's `date` moved on by the place's own day. */
export function cityDayView(
  state: ForecastState,
  city: ListCity,
  date: string,
  showDays: boolean,
  t: CityDayText,
) {
  const own = city.day ?? 0;
  const shown = laterDate(date, own);
  const value = state.status === "done" ? state.value : [];
  const day: DayForecast | null = value.find((entry) => entry.date === shown) ?? null;
  const last = value.at(-1)?.date;
  // Judged from what the place's forecast holds, not a fixed number of days.
  const beyond = state.status === "done" && !day && last !== undefined && shown > last;
  return {
    loading: state.status === "loading",
    failed: state.status === "failed",
    day,
    missing: state.status === "done" && !day && !beyond,
    beyond: beyond ? t("forecast.dayBeyond", { date: weekdayDate(shown) }) : null,
    heading: showDays ? dayLabel(date, own, t) : null,
    visitDay: String(own),
    options: showDays ? dayOptions(date, own, t) : [],
  };
}
