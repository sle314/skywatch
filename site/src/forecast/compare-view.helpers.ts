import { hasDays } from "@/cities/city-lists";
import { type ListCity, MAX_DAY } from "@/cities/list-validation";
import type { TownOpening } from "@/forecast/town-dialog.helpers";
import type { Translate } from "@/i18n";
import { laterDate, mediumDay, shortWeekday, weekday, weekdayDate } from "@/i18n/format";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { DayForecast } from "@/weather/types";
import type { ForecastState } from "@/weather/use-forecast";

export type CityDayText = Translate<
  | "forecast.dayLabel"
  | "forecast.dayNumber"
  | "forecast.dayBeyond"
  | "forecast.todayThere"
  | "forecast.openCityDay"
  | "forecast.placeInFull"
  | "town.forecastFor"
>;

/** The day shown for every city: the chosen one when it is among `dates`, else the first. */
export function compareViewView(dates: string[], chosen: string | null) {
  const index = Math.max(0, chosen ? dates.indexOf(chosen) : 0);
  const current = dates[index] ?? "";
  return {
    current,
    weekday: current && weekday(current),
    shortWeekday: current && shortWeekday(current),
    date: current && mediumDay(current),
    previous: dates[index - 1] ?? null,
    next: dates[index + 1] ?? null,
  };
}

/** "Day 3 · Mon, Dec 21" for the place visited `day` days after the first `date`; "Day 3" when
 * the trip has no first day. */
const dayLabel = (date: string | null, day: number, t: CityDayText) =>
  date
    ? t("forecast.dayLabel", { number: day + 1, date: weekdayDate(laterDate(date, day)) })
    : t("forecast.dayNumber", { number: day + 1 });

/** The days a place can be set to: the forecast's, and on to day `through` (a list planned
 * further ahead, at most the last day a list can hold), plus its own when it lies past them. */
export function dayOptions(date: string | null, own: number, t: CityDayText, through = 0) {
  const last = Math.min(MAX_DAY, Math.max(MAX_FORECAST_DAYS - 1, through));
  const days = Array.from({ length: last + 1 }, (_, day) => day);
  if (own > last) days.push(own);
  return days.map((day) => ({ value: String(day), label: dayLabel(date, day, t) }));
}

/** Whether each place shows the day it is visited on: once any has one, or when asked to. */
export const daysShown = (cities: ListCity[], chosen: boolean) => chosen || hasDays(cities);

/** One place's row: its forecast for the stepper's `date` moved on by the place's own day, each
 * date on the place's own calendar. */
export function cityDayView(
  state: ForecastState,
  city: ListCity,
  date: string,
  showDays: boolean,
  t: CityDayText,
) {
  const own = city.day ?? 0;
  const value = state.status === "done" ? state.value.days : [];
  const wanted = laterDate(date, own);
  // A forecast starts on the place's own today, so a day before it is already over there: a
  // place a day ahead of the viewer shows its today rather than nothing.
  const first = value[0]?.date;
  const shown = first !== undefined && wanted < first ? first : wanted;
  const day: DayForecast | null = value.find((entry) => entry.date === shown) ?? null;
  const last = value.at(-1)?.date;
  // Judged from what the place's forecast holds, not a fixed number of days.
  const beyond = state.status === "done" && !day && last !== undefined && shown > last;
  return {
    loading: state.status === "loading",
    failed: state.status === "failed",
    day,
    // Every row compares the same day, so the card's name says whose it is.
    openLabel: day ? t("forecast.openCityDay", { city: city.name, day: mediumDay(day.date) }) : "",
    townLabel: t("town.forecastFor", { place: city.name }),
    fullName: city.country
      ? t("forecast.placeInFull", { name: city.name, country: city.country })
      : city.name,
    missing: state.status === "done" && !day && !beyond,
    beyond: beyond ? t("forecast.dayBeyond", { date: weekdayDate(shown) }) : null,
    heading:
      shown !== wanted
        ? t("forecast.todayThere", { date: weekdayDate(shown) })
        : showDays
          ? dayLabel(date, own, t)
          : null,
    visitDay: String(own),
    options: showDays ? dayOptions(date, own, t) : [],
  };
}

/** A compared place opened in the town dialog: on `date`'s hours, or on its days, reaching the
 * day compared (`reach`). */
export function compareOpening(
  city: ListCity,
  { date, reach }: { date: string | null; reach: string | null },
  opener: HTMLElement | null,
): TownOpening {
  const { id, name, country, latitude, longitude } = city;
  return {
    place: { id, name, country, latitude, longitude },
    km: null,
    kmMark: false,
    timed: null,
    marks: [],
    date,
    reach,
    opener,
  };
}
