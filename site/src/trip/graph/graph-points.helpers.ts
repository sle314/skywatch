import type { Translate } from "@/i18n";
import { weekdayTime } from "@/i18n/format";
import { stopName } from "@/trip/stops/stop-rows.helpers";
import { type Stop, weatherAt } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";
import { conditionKind } from "@/weather/conditions";
import { chanceMark, conditionText, rainAmount, rainText } from "@/weather/describe";
import { type Highlight, highlightsOf } from "@/weather/highlights";
import type { Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

/** The texts the points' summary and table rows need. */
export type GraphPointsText = TripText &
  Translate<
    | "trip.graphWettest"
    | "trip.graphDry"
    | "trip.graphNoRain"
    | "trip.graphNoRainShown"
    | "trip.graphRainUnknown"
    | "trip.graphSummary"
    | "trip.graphSummaryEven"
    | "trip.graphSummaryUntil"
    | "trip.graphSummaryEvenUntil"
    | "trip.graphSummaryUnshown"
    | "trip.graphSummaryEvenShown"
    | "trip.graphWhen"
    | "trip.graphWettestNow"
  >;

/** A stop the forecast answered for: where and when, and the weather then. */
export interface GraphPoint {
  /** The stop's index in the trip. */
  index: number;
  name: string;
  time: number;
  /** The stop's own zone, whose clock its time is told by; the viewer's where not known. */
  zone?: string;
  /** Millimetres, or null where the forecast gives none: no bar is drawn. */
  rain: number | null;
  /** Percent, or null where the forecast gives none. */
  chance: number | null;
  temperature: number;
  snow: boolean;
  code: number;
  /** Every kind of weather to watch for the hour brings, ticked or not. */
  highlights: Highlight[];
}

type RainyPoint = GraphPoint & { rain: number };

/** The points whose rain rounds above 0 mm; less reads as dry, as the table says. */
export const wetPoints = (points: GraphPoint[]): RainyPoint[] =>
  points.filter((point): point is RainyPoint => point.rain !== null && rainAmount(point.rain) > 0);

/** The stops with weather found at `times` (one instant per stop, null for none), in trip order;
 * stops before or past the forecast's hours are left out. */
export function graphPoints(
  stops: Stop[],
  times: readonly (number | null)[],
  hours: TimedWeather[][],
  days: Span,
  t: TripText,
  zones: (string | undefined)[] = [],
): GraphPoint[] {
  return stops.flatMap((stop, index) => {
    const time = times[index];
    if (time == null) return [];
    const at = weatherAt(hours[index] ?? [], time, days);
    if (at.status !== "found") return [];
    const { weather } = at;
    return [
      {
        index,
        name: stopName(stop, t),
        time,
        zone: zones[index],
        rain: weather.precipitation,
        chance: weather.precipitationProbability,
        temperature: weather.temperature,
        snow: conditionKind(weather.code) === "snow",
        code: weather.code,
        highlights: highlightsOf(weather),
      },
    ];
  });
}

/** "Wettest: 2.4 mm at Milan, Sat 15:00; 4 to 12 °C", or "No rain on the way; …" (never
 * while a stop's amount is unknown), or "…; 9 °C all the way" when every stop rounds to the
 * same degree. With `until`, the last stop the forecast reaches, it speaks only that far:
 * "No rain; 4 to 12 °C; forecast until Lyon"; with `unshown`, the stops before that left off the
 * graph, only for the stops shown: "No rain at the stops shown; …; 2 stops without a forecast".
 * With `now`, every point is the same hour, so the wettest goes without it. */
export function graphSummary(
  points: GraphPoint[],
  t: GraphPointsText,
  timeZone?: string,
  { until, unshown = 0, now = false }: { until?: string; unshown?: number; now?: boolean } = {},
): string {
  const wettest = wetPoints(points).reduce<RainyPoint | null>(
    (best, point) => (best === null || point.rain > best.rain ? point : best),
    null,
  );
  const rain = wettest
    ? now
      ? t("trip.graphWettestNow", { rain: rainText(wettest.rain, t), place: wettest.name })
      : t("trip.graphWettest", {
          rain: rainText(wettest.rain, t),
          place: wettest.name,
          when: t("trip.graphWhen", weekdayTime(wettest.time, wettest.zone ?? timeZone)),
        })
    : points.some((point) => point.rain === null)
      ? t("trip.graphRainUnknown")
      : unshown > 0
        ? t("trip.graphNoRainShown")
        : until === undefined
          ? t("trip.graphDry")
          : t("trip.graphNoRain");
  const temperatures = points.map((point) => Math.round(point.temperature));
  const min = Math.min(...temperatures);
  const max = Math.max(...temperatures);
  let summary: string;
  if (until !== undefined) {
    summary =
      min === max
        ? t("trip.graphSummaryEvenUntil", { rain, value: min, place: until })
        : t("trip.graphSummaryUntil", { rain, min, max, place: until });
  } else if (min !== max) summary = t("trip.graphSummary", { rain, min, max });
  // "All the way" only when every stop is shown.
  else if (unshown > 0) summary = t("trip.graphSummaryEvenShown", { rain, value: min });
  else summary = t("trip.graphSummaryEven", { rain, value: min });
  return unshown > 0 ? t("trip.graphSummaryUnshown", { summary, count: unshown }) : summary;
}

/** The table's rows, one per point, `position` saying when or where it is. */
export const graphRows = (
  points: GraphPoint[],
  position: (point: GraphPoint) => string,
  t: GraphPointsText,
) =>
  points.map((point) => ({
    id: `${point.index}`,
    name: point.name,
    position: position(point),
    condition: conditionText(point.code, t),
    temperature: t("day.degrees", { value: point.temperature }),
    rain: point.rain === null ? "" : rainText(point.rain, t),
    chance: point.chance === null ? "" : chanceMark(point.chance, t).text,
  }));
