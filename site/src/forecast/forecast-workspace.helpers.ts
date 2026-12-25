import { recallCityList } from "@/cities/city-lists";
import { coordinates } from "@/cities/coordinates";
import type { SavedCityList } from "@/cities/list-validation";
import { loadedStart, loadedTrip, tieTo, tripOf, type WorkingTrip } from "@/cities/working-trip";
import type { Translate } from "@/i18n";
import { daysFrom } from "@/i18n/format";
import type { SiteView } from "@/layout/view-switcher.helpers";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { City } from "@/weather/types";

export type ForecastView = Exclude<SiteView, "route" | "lists">;

export const DEFAULT_DAYS = 10;

/** A number of days as text ("7"), or `DEFAULT_DAYS` for anything not a whole 1 to 16. */
export function parseDays(text: string | null): number {
  const days = Number(text);
  return Number.isInteger(days) && days >= 1 && days <= MAX_FORECAST_DAYS ? days : DEFAULT_DAYS;
}

export type HeadingText = Translate<
  | "forecast.compareTitle"
  | "forecast.compareSubtitle"
  | "forecast.cityTitle"
  | "forecast.citySubtitle"
  | "forecast.noCityTitle"
  | "forecast.noCitySubtitle"
>;

/** How many days the Days setting must show to reach `date` among the forecast's `dates` (all
 * of them, from today), or 0 when it lies outside them. */
export function daysToReach(dates: string[], date: string | null): number {
  return date ? dates.indexOf(date) + 1 : 0;
}

/** Every day the forecast holds, from `today`. */
const forecastDates = (today: Date) => daysFrom(today, MAX_FORECAST_DAYS);

/** The fewest days the Days setting may show: enough to reach the `date` asked for and, in the
 * comparison, the trip's first day, so lowering Days never moves the trip (and the first day the
 * next change stores) to today. */
export function leastDays(view: ForecastView, today: Date, trip: WorkingTrip, date: string | null) {
  const dates = forecastDates(today);
  const start = view === "compare" ? (trip.start ?? null) : null;
  return Math.max(daysToReach(dates, date), daysToReach(dates, start));
}

/** The page at `path`, opened on `date` when there is one. */
export const dateHref = (path: string, date: string | null) =>
  date ? `${path}?date=${date}` : path;

/** A saved list opened in Compare cities from another page: the trip it becomes (a copy, so
 * changing it never changes the list), from that list as it was read, and the address to go to,
 * on its first day. */
export function compareOpening(list: SavedCityList, today: Date) {
  const reachable = forecastDates(today);
  const opened = loadedTrip({ ...list, cities: recallCityList(list) }, reachable);
  return {
    trip: tripOf(opened.cities, opened.start, tieTo(list, opened.start)),
    // Kept for a list without days too, where it is only the day to show.
    href: dateHref("/compare", loadedStart(list, reachable) ?? null),
  };
}

/** The day the address asks for; the comparison falls back to the trip's own first day, so
 * coming back from another view shows the trip where it was. */
export const askedDate = (view: ForecastView, param: string | null, trip: WorkingTrip) =>
  param ?? (view === "compare" ? (trip.start ?? null) : null);

/** The day to put in the address when a change to the trip loses the day the comparison asked
 * for (its first day, for want of a `?date=`), so the stepper stays on the `shown` day; null to
 * leave the address as it is. */
export const dateToKeep = (
  view: ForecastView,
  param: string | null,
  trip: WorkingTrip,
  next: WorkingTrip,
  shown: string,
) => (askedDate(view, param, trip) && !askedDate(view, param, next) ? shown : null);

/** The city whose forecast is shown alone: the chosen one, else the first. */
export function selectedCity(cities: City[], selectedId: string | null): City | null {
  return cities.find((city) => city.id === selectedId) ?? cities[0] ?? null;
}

export function workspaceHeading(
  view: ForecastView,
  cities: City[],
  city: City | null,
  t: HeadingText,
) {
  if (view === "compare") {
    return {
      title: t("forecast.compareTitle"),
      subtitle: t("forecast.compareSubtitle", { count: cities.length }),
    };
  }
  if (!city) return { title: t("forecast.noCityTitle"), subtitle: t("forecast.noCitySubtitle") };
  return {
    title: t("forecast.cityTitle", { name: city.name }),
    subtitle: t("forecast.citySubtitle", { coordinates: coordinates(city), country: city.country }),
  };
}
