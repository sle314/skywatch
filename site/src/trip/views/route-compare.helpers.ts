import { clearDays, hasDays, lastDay } from "@/cities/city-lists";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { placesStamp } from "@/cities/working-trip";
import type { CompareRoute } from "@/forecast/compare-view.helpers";
import type { Translate } from "@/i18n";
import { instantDate, laterDate, localDay } from "@/i18n/format";
import { HOUR_MS } from "@/shared/clock";
import type { Loaded } from "@/shared/loaded.helpers";
import type { Stop } from "@/trip/stops/stops";
import { lastForecastHour, PERIOD_HOURS } from "@/weather/open-meteo.helpers";
import { routeCardForecast } from "@/weather/route-cards.helpers";
import type { TimedWeather } from "@/weather/types";
import type { CardForecastState } from "@/weather/use-forecast";

export type RouteCompareText = Translate<"trip.compareUntimed">;

/** The Compare tab's towns and shown day, whether their days are being chosen, and the `stamp`
 * and `ids` of the route's towns they came from. */
export interface RouteCompare {
  stamp: string;
  ids: string[];
  cities: ListCity[];
  date: string | null;
  choosing: boolean;
}

type CompareDraft = Pick<SavedCityList, "start" | "cities">;

/** The Compare tab as the route's towns open in it: on the trip's own first day, even one already
 * past, so a trip under way keeps its real dates. Without a departure there is no day to count
 * from, so every town shows today. */
export const routeCompareStart = (draft: CompareDraft): RouteCompare => ({
  stamp: placesStamp(draft),
  ids: draft.cities.map((city) => city.id),
  cities: draft.start ? draft.cities : clearDays(draft.cities),
  date: draft.start ?? null,
  choosing: false,
});

/** The forecast's last date on the viewer's calendar that can hold a card: east of UTC its last
 * hour falls just past local midnight, on a date with no period to draw. */
export const lastForecastDate = (now: Date, timeZone?: string) =>
  instantDate(lastForecastHour(now.getTime()) - PERIOD_HOURS[0] * HOUR_MS, timeZone);

const laterOf = (a: string, b: string) => (a > b ? a : b);
const earlierOf = (a: string, b: string) => (a < b ? a : b);

/**
 * The days the Compare tab steps through, all within what the route's forecast holds: today alone
 * without a departure; the trip's first day alone while the towns have days or they are being
 * chosen, as each row is then its own day of the trip, counted from the first; else the trip's
 * days from today on, never past the forecast's end.
 */
export function routeCompareDates(
  draft: CompareDraft,
  { cities, choosing }: Pick<RouteCompare, "cities" | "choosing">,
  now: Date,
): string[] {
  const { start } = draft;
  if (!start) return [localDay(now)];
  if (choosing || hasDays(cities)) return [start];
  const from = laterOf(start, localDay(now));
  const to = earlierOf(laterDate(start, lastDay(draft.cities)), lastForecastDate(now));
  const dates: string[] = [];
  for (let date = from; date <= to; date = laterDate(date, 1)) {
    dates.push(date);
  }
  return dates.length > 0 ? dates : [start];
}

/** The route's forecast as the Compare tab reads it: each stop's hours and zone, by stop. */
export interface RouteCompareSource {
  stops: Stop[] | null;
  status: Loaded<unknown, unknown>["status"];
  hours: TimedWeather[][] | null;
  zones: (string | undefined)[];
  timeZone: string;
}

const LOADING: CardForecastState = { status: "loading" };

/**
 * Each listed town's cards (by its id, in the list's order), drawn from the route's forecast. The
 * towns are the route's stops but the km marks, in order (`routeListCities`); should the two ever
 * disagree, every town waits rather than show another's weather. A stop the forecast holds no
 * hours for (left before today, or past the forecast) has no days.
 */
export function routeCompareForecasts(
  ids: string[],
  { stops, status, hours, zones, timeZone }: RouteCompareSource,
  now: number,
): Map<string, CardForecastState> {
  const named = (stops ?? []).flatMap((stop, index) => (stop.kind === "mark" ? [] : [index]));
  const failed = status === "failed";
  const ready = status === "done" && hours !== null && named.length === ids.length;
  return new Map(
    ids.map((id, order): [string, CardForecastState] => {
      if (failed) return [id, { status: "failed", error: "unavailable" }];
      const index = named[order];
      if (!ready || index === undefined) return [id, LOADING];
      const stopHours = hours[index] ?? [];
      const zone = zones[index] ?? timeZone;
      return [id, { status: "done", value: routeCardForecast(stopHours, zone, now) }];
    }),
  );
}

/** What the Compare tab's rows need of the route besides the towns: each town's cards, the trip's
 * last day (0 without a departure), the viewer's today and the forecast's last date, a note when
 * untimed, and whether the towns' days are being chosen, with the handler that starts it. */
export function compareRoute(
  draft: CompareDraft,
  forecasts: Map<string, CardForecastState>,
  { choosing, onChooseDays }: Pick<CompareRoute, "choosing" | "onChooseDays">,
  now: Date,
  t: RouteCompareText,
): CompareRoute {
  return {
    forecastOf: (id) => forecasts.get(id) ?? LOADING,
    lastDay: draft.start ? lastDay(draft.cities) : 0,
    today: localDay(now),
    lastDate: lastForecastDate(now),
    note: draft.start ? null : t("trip.compareUntimed"),
    choosing,
    onChooseDays,
  };
}
