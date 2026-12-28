import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { loadedStart, placesStamp } from "@/cities/working-trip";
import { daysFrom, laterDate, localDay } from "@/i18n/format";
import { type CardDates, MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";

/** The Compare tab's towns and shown day, and the `stamp` of the route's towns they came from. */
export interface RouteCompare {
  stamp: string;
  cities: ListCity[];
  date: string | null;
}

/** The Compare tab as the route's towns open in it: on their first day moved into the `dates`
 * the stepper offers, as a saved list opens. */
export const routeCompareStart = (
  draft: Pick<SavedCityList, "start" | "cities">,
  dates: string[],
): RouteCompare => ({
  stamp: placesStamp(draft),
  cities: draft.cities,
  date: loadedStart(draft, dates) ?? null,
});

/** Open-Meteo answers a request asking a date past a place's forecast with an error for the
 * whole request, and a town behind the viewer's clock may not have the forecast's last date yet. */
const SAFE_FORECAST_DAYS = MAX_FORECAST_DAYS - 1;

/** The days the Compare tab steps through, from the viewer's today, and the dates each town is
 * asked: the same span, so the stepper never reaches a day not asked and moving the departure
 * asks nothing again. */
export function routeCompareDates(now: Date): { dates: string[]; asked: CardDates } {
  const from = localDay(now);
  const to = laterDate(from, SAFE_FORECAST_DAYS - 1);
  return { dates: daysFrom(now, SAFE_FORECAST_DAYS), asked: { from, to } };
}
