import type { Translate } from "@/i18n";
import { clockTime, instantDay, listText } from "@/i18n/format";
import { HOUR_SECONDS } from "@/shared/clock";
import type { StopTimes, TimelineStop } from "@/trip/days/timeline";
import {
  aboutAsGood,
  departureScorer,
  stopWeights,
  verdictOf,
} from "@/trip/departure/departure-advice.helpers";
import { stopName } from "@/trip/stops/stop-rows.helpers";
import type { Stop } from "@/trip/stops/stops";
import { durationText, type TripText } from "@/trip/trip-text";
import { HIGHLIGHTS, type Highlight, highlightsOf } from "@/weather/highlights";
import { nearestHour } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

/** The summary's lines, in order, so every column lines up with the others. */
export const SUMMARY_LINES = [
  "leaves",
  "arrives",
  "door",
  "driving",
  "days",
  "distance",
  "weather",
  "wet",
  "watched",
  "rain",
  "temperatures",
  "forecast",
] as const;
type SummaryLine = (typeof SUMMARY_LINES)[number];

export type SummaryText = TripText &
  Translate<
    | `trip.compare.line.${SummaryLine}`
    | `trip.compare.weather.${"clear" | "mixed" | "rough"}`
    | "trip.compare.noDeparture"
    | "trip.compare.noNights"
    | "trip.compare.days"
    | "trip.compare.durationDays"
    | "trip.compare.wetOf"
    | "trip.compare.watched"
    | "trip.compare.rainAt"
    | "trip.compare.temperatures"
    | "trip.compare.forecastUntil"
    | "trip.compare.noForecast"
    | "trip.compare.distance"
    | "trip.summaryDeparture"
    | `trip.highlight.${Highlight}`
  >;

interface SummaryInput {
  stops: Stop[];
  timeline: TimelineStop[];
  times: StopTimes | null;
  /** Each stop's forecast hours, null until the forecast is in. */
  hours: TimedWeather[][] | null;
  departure: number;
  leaveAt: readonly (string | null)[];
  distanceKm: number;
  timeZone?: string;
}

interface Stretch {
  kind: Highlight;
  seconds: number;
  place: string;
}

/** What the columns are compared on: null where a trip can't be measured on it. */
export interface TripFigures {
  /** Bad weather per hour of driving. */
  weather: number | null;
  wetSeconds: number | null;
  doorSeconds: number | null;
  drivingSeconds: number;
  days: number;
  /** The watched weather met for the most driving, and the first stop it is met at. */
  worst: Stretch | null;
  /** The same among rain and snow, which the wet line counts. */
  worstWet: Stretch | null;
}

const DAY_SECONDS = 24 * HOUR_SECONDS;

/** A door-to-door time as it reads: to the minute under a day, to the hour from a day on. */
function shownDuration(seconds: number) {
  if (seconds < DAY_SECONDS) return { days: 0, hours: 0, seconds: Math.round(seconds / 60) * 60 };
  const total = Math.round(seconds / HOUR_SECONDS);
  const days = Math.floor(total / 24);
  const hours = total - days * 24;
  return { days, hours, seconds: total * HOUR_SECONDS };
}

function longDuration(seconds: number, t: SummaryText) {
  const shown = shownDuration(seconds);
  if (shown.days === 0) return durationText(seconds, t);
  return t("trip.compare.durationDays", { days: shown.days, hours: shown.hours });
}

const moment = (instant: number, t: SummaryText, timeZone?: string) =>
  t("trip.summaryDeparture", {
    day: instantDay(instant, timeZone),
    time: clockTime(instant, timeZone),
  });

/** The driving time with the breaks: each day's last stop holds the breaks taken on that day. */
function drivingWithBreaks(timeline: TimelineStop[]) {
  const last = timeline.at(-1);
  if (!last) return 0;
  const breaks = timeline
    .filter((stop, index) => stop.overnight || index === timeline.length - 1)
    .reduce((sum, stop) => sum + stop.breaks, 0);
  return last.seconds + breaks;
}

/** Each stop's weather in the hour the car gets there, null where the forecast holds none. */
function arrivalWeather(hours: TimedWeather[][], times: StopTimes) {
  return times.arrivals.map((arrival, index) => {
    const hour = nearestHour(arrival);
    return hours[index]?.find((each) => each.time === hour) ?? null;
  });
}

/** A trip's summary lines (null for a line it has nothing to say on) and the figures the columns
 * are compared on. An untimed trip has no arrival hours, so only its days, distance and driving
 * read. */
export function tripSummary(input: SummaryInput, t: SummaryText) {
  const { stops, timeline, times, hours, departure, timeZone } = input;
  const driving = drivingWithBreaks(timeline);
  const dayCount = (timeline.at(-1)?.day ?? 0) + 1;
  const nightTowns = timeline.flatMap((stop, index) => {
    const at = stops[index];
    return stop.overnight && at ? [stopName(at, t)] : [];
  });
  const lines: Record<SummaryLine, string | null> = {
    leaves: times ? moment(departure, t, timeZone) : t("trip.compare.noDeparture"),
    arrives: null,
    door: null,
    driving: durationText(driving, t),
    days:
      nightTowns.length > 0
        ? t("trip.compare.days", { count: dayCount, towns: listText(nightTowns) })
        : t("trip.compare.noNights"),
    distance: t("trip.compare.distance", { km: Math.round(input.distanceKm) }),
    weather: null,
    wet: null,
    watched: null,
    rain: null,
    temperatures: null,
    forecast: null,
  };
  const figures: TripFigures = {
    weather: null,
    wetSeconds: null,
    doorSeconds: null,
    drivingSeconds: driving,
    days: dayCount,
    worst: null,
    worstWet: null,
  };
  const arrival = times?.arrivals.at(-1);
  if (!times || arrival === undefined) return { lines, figures };

  figures.doorSeconds = (arrival - departure) / 1000;
  lines.arrives = moment(arrival, t, timeZone);
  lines.door = longDuration(figures.doorSeconds, t);
  if (!hours) return { lines, figures };

  const score = departureScorer(timeline, hours, input.leaveAt)(departure);
  if (typeof score === "number") lines.weather = t(`trip.compare.weather.${verdictOf(score)}`);
  const weather = arrivalWeather(hours, times);
  const lastKnown = weather.findLastIndex((each) => each !== null);
  const lastStop = stops[lastKnown];
  if (lastKnown === -1 || !lastStop) {
    lines.forecast = t("trip.compare.noForecast");
    return { lines, figures };
  }
  if (lastKnown < weather.length - 1) {
    lines.forecast = t("trip.compare.forecastUntil", { place: stopName(lastStop, t) });
  }

  const weights = stopWeights(timeline.map((stop) => stop.seconds));
  const kinds = weather.map((each) => (each ? highlightsOf(each) : []));
  // Only a trip the forecast covers whole can be measured on its weather against the others.
  if (lastKnown === weather.length - 1) {
    if (typeof score === "number") figures.weather = score;
    const wet = kinds.reduce(
      (sum, found, index) =>
        found.includes("rain") || found.includes("snow") ? sum + (weights[index] ?? 0) : sum,
      0,
    );
    figures.wetSeconds = wet;
    figures.worst = worstStretch(HIGHLIGHTS, kinds, weights, stops, t);
    figures.worstWet = worstStretch(WET_KINDS, kinds, weights, stops, t);
    lines.wet = t("trip.compare.wetOf", {
      wet: durationText(wet, t),
      total: durationText(timeline.at(-1)?.seconds ?? 0, t),
    });
  }
  const watched = HIGHLIGHTS.flatMap((kind) => {
    const count = kinds.filter((found) => found.includes(kind)).length;
    return count > 0
      ? [t("trip.compare.watched", { kind: t(`trip.highlight.${kind}`), count })]
      : [];
  });
  lines.watched = watched.length > 0 ? watched.join(" · ") : null;

  const known = weather.flatMap((each, index) => (each ? [{ each, index }] : []));
  const rain = known.reduce((sum, { each }) => sum + (each.precipitation ?? 0), 0);
  const wettest = known.reduce((most, next) =>
    (next.each.precipitation ?? 0) > (most.each.precipitation ?? 0) ? next : most,
  );
  const wettestStop = stops[wettest.index];
  const wettestAt = times.arrivals[wettest.index];
  if (rain > 0 && wettestStop && wettestAt !== undefined) {
    lines.rain = t("trip.compare.rainAt", {
      mm: Math.round(rain * 10) / 10,
      place: stopName(wettestStop, t),
      time: clockTime(wettestAt, timeZone),
    });
  }
  const temperatures = known.map(({ each }) => Math.round(each.temperature));
  lines.temperatures = t("trip.compare.temperatures", {
    low: Math.min(...temperatures),
    high: Math.max(...temperatures),
  });
  return { lines, figures };
}

const WET_KINDS: readonly Highlight[] = ["rain", "snow"];

function worstStretch(
  among: readonly Highlight[],
  kinds: Highlight[][],
  weights: number[],
  stops: Stop[],
  t: SummaryText,
) {
  let worst: Stretch | null = null;
  for (const kind of among) {
    const met = kinds.flatMap((found, index) => (found.includes(kind) ? [index] : []));
    const seconds = met.reduce((sum, index) => sum + (weights[index] ?? 0), 0);
    const first = met[0];
    const stop = first === undefined ? undefined : stops[first];
    if (stop && seconds > (worst?.seconds ?? 0)) {
      worst = { kind, seconds, place: stopName(stop, t) };
    }
  }
  return worst;
}

/** The lines a column can be marked Best on. */
export const BEST_LINES = ["weather", "wet", "door", "driving", "days"] as const;
export type BestLine = (typeof BEST_LINES)[number];

const FIGURE_OF = {
  weather: "weather",
  wet: "wetSeconds",
  door: "doorSeconds",
  driving: "drivingSeconds",
  days: "days",
} as const satisfies Record<BestLine, keyof TripFigures>;

/** A wet drive only wins by this much less time in rain or snow than every other. */
export const WET_MARGIN_SECONDS = 30 * 60;

/** What a column tells the others to be compared: null figures when it can't be measured
 * (failed, not searched, or its departure stale). */
export interface ColumnReport {
  label: string;
  loading: boolean;
  figures: TripFigures | null;
}

/** The columns marked Best on each line, by key: none while any column loads, on a line fewer than
 * two can be measured on, or where every one ties. Weather marks one only when no other is about
 * as good; driving in rain or snow only when it is `WET_MARGIN_SECONDS` less than every other. */
export function bestTrips(reports: Record<string, ColumnReport>) {
  const marks: Record<BestLine, string[]> = {
    weather: [],
    wet: [],
    door: [],
    driving: [],
    days: [],
  };
  const all = Object.entries(reports);
  if (all.some(([, report]) => report.loading)) return marks;
  for (const line of BEST_LINES) {
    const measured = all.flatMap(([key, { figures }]) => {
      const value = figures?.[FIGURE_OF[line]];
      if (typeof value !== "number") return [];
      // Times are compared as they read, so a gap the text doesn't show doesn't decide.
      return [
        {
          key,
          value:
            line === "door"
              ? shownDuration(value).seconds
              : line === "driving"
                ? Math.round(value / 60)
                : value,
        },
      ];
    });
    if (measured.length < 2) continue;
    const least = Math.min(...measured.map((each) => each.value));
    const winners = measured.filter((each) => each.value === least);
    const rest = measured.filter((each) => each.value !== least);
    if (rest.length === 0) continue;
    const clear =
      line === "weather"
        ? winners.length === 1 && rest.every((each) => !aboutAsGood(each.value, least))
        : line === "wet"
          ? rest.every((each) => each.value - least >= WET_MARGIN_SECONDS)
          : true;
    if (clear) marks[line] = winners.map((each) => each.key);
  }
  return marks;
}

export type LineMarks = ReturnType<typeof bestTrips>;
/** Each line's Best, and the one trip best overall. */
export type BestMarks = LineMarks & { overall: string | null };

/** The line above the columns naming each line's winners, null when nothing is marked. */
export function winnersLine(
  marks: LineMarks,
  reports: Record<string, ColumnReport>,
  t: Translate<`trip.compare.best.${BestLine}` | "trip.compare.winner">,
) {
  const parts = BEST_LINES.flatMap((line) => {
    const labels = marks[line].flatMap((key) => {
      const report = reports[key];
      return report ? [report.label] : [];
    });
    return labels.length > 0
      ? [
          t("trip.compare.winner", {
            line: t(`trip.compare.best.${line}`),
            trips: listText(labels),
          }),
        ]
      : [];
  });
  return parts.length > 0 ? parts.join(" · ") : null;
}
