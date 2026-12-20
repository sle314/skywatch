import { coordinates } from "@/cities/coordinates";
import type { WorkingTrip } from "@/cities/working-trip";
import type { Translate } from "@/i18n";
import { daysFrom } from "@/i18n/format";
import type { SiteView } from "@/layout/view-switcher.helpers";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { City } from "@/weather/types";

export type ForecastView = Exclude<SiteView, "route">;

export const DEFAULT_DAYS = 10;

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
export const forecastDates = (today: Date) => daysFrom(today, MAX_FORECAST_DAYS);

/** The Days setting raised, never lowered, to reach `date` within the forecast from `today`. */
export const raisedDays = (days: number, today: Date, date: string | null) =>
  Math.max(days, daysToReach(forecastDates(today), date));

/** The fewest days the comparison's Days setting may show: enough to reach the trip's first day,
 * so lowering it never moves the trip (and the next change's stored first day) to today. */
export const leastDays = (view: ForecastView, today: Date, trip: WorkingTrip) =>
  view === "compare" ? daysToReach(forecastDates(today), trip.start ?? null) : 0;

/** The day to show once a saved list is loaded as `trip`: its first day, and only in the
 * comparison, as a date on the single-city view opens that day's hours instead. */
export const dateOnLoad = (view: ForecastView, trip: WorkingTrip): string | null =>
  view === "compare" ? (trip.start ?? null) : null;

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
