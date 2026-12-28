import { hasDays } from "@/cities/city-lists";
import { type ListCity, MAX_DAY } from "@/cities/list-validation";
import type { TownOpening } from "@/forecast/town-dialog.helpers";
import type { Translate } from "@/i18n";
import { laterDate, mediumDay, shortWeekday, weekday, weekdayDate } from "@/i18n/format";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { CardDay } from "@/weather/types";
import type { CardForecastState } from "@/weather/use-forecast";

export type CityDayText = Translate<
  | "forecast.dayLabel"
  | "forecast.dayNumber"
  | "forecast.dayBeyond"
  | "forecast.outsideTrip"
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
 * further ahead, at most the last day a list can hold), or only up to day `cap` when given, plus
 * its own when it lies past them. */
export function dayOptions(
  date: string | null,
  own: number,
  t: CityDayText,
  { through = 0, cap }: { through?: number; cap?: number } = {},
) {
  const last = cap ?? Math.min(MAX_DAY, Math.max(MAX_FORECAST_DAYS - 1, through));
  const days = Array.from({ length: last + 1 }, (_, day) => day);
  if (own > last) days.push(own);
  return days.map((day) => ({ value: String(day), label: dayLabel(date, day, t) }));
}

/** Whether each place shows the day it is visited on: once any has one, or when asked to. */
export const daysShown = (cities: ListCity[], chosen: boolean) => chosen || hasDays(cities);

/** The span of a route's forecast, which holds only the trip's days: `lastDay`, the trip's last,
 * counted from its first, from the viewer's `today` up to the forecast's `lastDate`. */
export interface RouteDays {
  lastDay: number;
  today: string;
  lastDate: string;
}

/** The route a comparison's rows come from, when they are its towns: each town's cards from the
 * route's own forecast, a note to show above them, and whether the towns' days are being chosen,
 * held with the route as it changes the days the stepper offers. */
export interface CompareRoute extends RouteDays {
  forecastOf: (id: string) => CardForecastState;
  note: string | null;
  choosing: boolean;
  onChooseDays: () => void;
}

/** One place's row: its forecast for the stepper's `date` moved on by the place's own day, each
 * date on the place's own calendar. */
export function cityDayView(
  state: CardForecastState,
  city: ListCity,
  date: string,
  showDays: boolean,
  t: CityDayText,
  route?: RouteDays,
) {
  const own = city.day ?? 0;
  const value = state.status === "done" ? state.value.days : [];
  const wanted = laterDate(date, own);
  // A day before the viewer's today on a trip under way: the town was passed, not a day ahead.
  const passed = route !== undefined && wanted < route.today;
  // A forecast starts on the place's own today, so a day before it is already over there: a
  // place a day ahead of the viewer shows its today rather than nothing.
  const first = value[0]?.date;
  const shown = !passed && first !== undefined && wanted < first ? first : wanted;
  const day: CardDay | null = value.find((entry) => entry.date === shown) ?? null;
  const last = route ? route.lastDate : value.at(-1)?.date;
  const lacking = state.status === "done" && !day;
  // Judged from what the place's forecast holds, not a fixed number of days; a route's town holds
  // only the trip's days, so judge "beyond" by the forecast's last date.
  const beyond = lacking && last !== undefined && shown > last;
  // A route's town that holds days, but not this one, is off the trip on this date.
  const outside = lacking && !beyond && !passed && route !== undefined && value.length > 0;
  return {
    loading: state.status === "loading",
    failed: state.status === "failed",
    // A route's forecast is one request, retried from the status line above the tabs.
    retryable: route === undefined,
    day,
    // Every row compares the same day, so the card's name says whose it is.
    openLabel: day ? t("forecast.openCityDay", { city: city.name, day: mediumDay(day.date) }) : "",
    townLabel: t("town.forecastFor", { place: city.name }),
    fullName: city.country
      ? t("forecast.placeInFull", { name: city.name, country: city.country })
      : city.name,
    missing: lacking && !beyond && !outside,
    outside: outside ? t("forecast.outsideTrip") : null,
    beyond: beyond ? t("forecast.dayBeyond", { date: weekdayDate(shown) }) : null,
    heading:
      shown !== wanted
        ? t("forecast.todayThere", { date: weekdayDate(shown) })
        : showDays
          ? dayLabel(date, own, t)
          : null,
    visitDay: String(own),
    options: showDays ? dayOptions(date, own, t, { cap: route?.lastDay }) : [],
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
