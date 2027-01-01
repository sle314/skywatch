import type { Translate } from "@/i18n";
import { clockTime, hourOfDay, instantDay, laterDate, localDay } from "@/i18n/format";
import { departureInstant, nextFullHour } from "@/trip/address/trip-url";
import { stopTimes, type TimelineStop } from "@/trip/days/timeline";
import { lastHour } from "@/trip/stops/stops";
import { conditionKind, FREEZING_CODES } from "@/weather/conditions";
import { nearestHour } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

/** The departures offered each day, as hours on the viewer's clock: the times drivers choose
 * between, few enough to score every one. */
const ADVICE_HOURS = [6, 8, 10, 12, 14, 16, 18, 20] as const;

/** Rain past this many millimetres an hour counts no more: a downpour is as bad as it gets. */
const RAIN_CAP_MM = 8;
const STRONG_WIND_KMH = 60;

/** Scores under these read as little bad weather on the way, and as some. */
const CLEAR_BELOW = 0.1;
const MIXED_BELOW = 1;

type Verdict = "clear" | "mixed" | "rough";

export const verdictOf = (score: number): Verdict =>
  score < CLEAR_BELOW ? "clear" : score < MIXED_BELOW ? "mixed" : "rough";

/** A best departure less than this much better than the viewer's own, in either measure, is
 * not worth moving for, unless the two read as different weather. */
const AS_GOOD_SHARE = 0.2;
const AS_GOOD_SCORE = 0.5;

/** Whether a score is close enough to the best to call it as good: the same verdict and a small
 * gap. */
export const aboutAsGood = (own: number, best: number) =>
  verdictOf(own) === verdictOf(best) &&
  (own - best < AS_GOOD_SCORE || own - best < AS_GOOD_SHARE * own);

/** How many other days get their own best departure beside the best overall. */
const OTHER_DAYS = 2;

/** Scores this close count as equal, so the sums' rounding never breaks a tie. */
const TIE = 1e-9;

/** How bad one hour's weather is to drive in: rain weighed by its chance (by its amount alone
 * when the chance is unknown, never as dry), doubled for snow or freezing rain, with storms,
 * strong wind and fog added; null when the rain amount is unknown, as guessing it would mislead. */
export function hourHazard(
  weather: Pick<TimedWeather, "code" | "precipitation" | "precipitationProbability" | "windSpeed">,
): number | null {
  if (weather.precipitation === null) return null;
  const rain = Math.min(weather.precipitation, RAIN_CAP_MM);
  const kind = conditionKind(weather.code);
  let hazard =
    weather.precipitationProbability === null
      ? rain
      : (rain * weather.precipitationProbability) / 100;
  if (kind === "snow" || FREEZING_CODES.includes(weather.code)) hazard *= 2;
  if (kind === "storm") hazard += 2;
  if (weather.windSpeed >= STRONG_WIND_KMH) hazard += 1;
  if (kind === "fog") hazard += 0.5;
  return hazard;
}

/** The last hour every stop's forecast holds, read from the answer rather than assumed, or null
 * when a stop has none. */
export function forecastEnd(hours: TimedWeather[][]): number | null {
  let end = Number.POSITIVE_INFINITY;
  for (const stop of hours) {
    const last = lastHour(stop);
    if (last === null) return null;
    end = Math.min(end, last);
  }
  return Number.isFinite(end) ? end : null;
}

/** The driving time each stop stands for: half the gap to the stop before and after it. */
export function stopWeights(seconds: number[]): number[] {
  return seconds.map((at, index) => ((seconds[index + 1] ?? at) - (seconds[index - 1] ?? at)) / 2);
}

/** A departure and how bad the weather on its trip is, per hour of driving. */
export interface Scored {
  at: number;
  score: number;
}

/** Why a departure can't be scored: its trip outlasts the forecast, or reaches an hour within it
 * that the answer leaves out or gives no rain amount for. */
export type Unscorable = "beyond" | "weatherUnknown";

/** Scores a departure by the hazard at each stop when the car gets there, averaged over the
 * driving time each stop stands for, so a score is per hour of driving; or why it can't be. */
export function departureScorer(
  timeline: TimelineStop[],
  hours: TimedWeather[][],
  leaveAt: readonly (string | null)[],
) {
  const byTime = hours.map((stop) => new Map(stop.map((hour) => [hour.time, hour])));
  const lastHours = hours.map(lastHour);
  const weights = stopWeights(timeline.map((stop) => stop.seconds));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  // A trip of no driving time weighs its stops alike.
  const weightOf = (index: number) => (total > 0 ? (weights[index] ?? 0) : 1);
  const totalWeight = total > 0 ? total : timeline.length;
  return (departure: number): number | Unscorable => {
    const { arrivals } = stopTimes(timeline, departure, leaveAt);
    let sum = 0;
    let weatherUnknown = false;
    for (const [index, arrival] of arrivals.entries()) {
      const hour = nearestHour(arrival);
      if (hour > (lastHours[index] ?? Number.NEGATIVE_INFINITY)) return "beyond";
      const weather = byTime[index]?.get(hour);
      const hazard = weather ? hourHazard(weather) : null;
      if (hazard === null) weatherUnknown = true;
      else sum += hazard * weightOf(index);
    }
    // Only once every stop is read, so a trip that also outlasts the forecast says that.
    if (weatherUnknown) return "weatherUnknown";
    return totalWeight > 0 ? sum / totalWeight : 0;
  };
}

/** The earliest departure compared: the next full hour on the viewer's clock. */
const firstDeparture = (now: number) => departureInstant(nextFullHour(new Date(now))) ?? now;

/**
 * The departures worth comparing from `now` to `end`: each day's `ADVICE_HOURS` on the
 * viewer's clock (read as wall times, so a day the clocks change on still starts at 06:00),
 * from the next full hour on.
 */
export function candidateDepartures(now: number, end: number): number[] {
  const first = firstDeparture(now);
  const today = localDay(new Date(now));
  const found: number[] = [];
  for (let day = 0; ; day += 1) {
    const date = laterDate(today, day);
    const instants = ADVICE_HOURS.flatMap((hour) => {
      const instant = departureInstant(`${date}T${hourOfDay(hour)}`);
      return instant === null ? [] : [instant];
    });
    const earliest = instants[0];
    if (earliest === undefined || earliest > end) break;
    for (const instant of instants) if (instant >= first && instant <= end) found.push(instant);
  }
  return found;
}

/** Where the viewer's own departure stands: its place among the departures compared, or why
 * it can't be scored; null without one, or for one already past. */
export type CurrentRank =
  | { kind: "ranked"; at: number; rank: number; of: number; score: number }
  | { kind: Unscorable }
  | null;

export interface Advice {
  /** The best departure, or null when no trip fits within the forecast. */
  best: Scored | null;
  /** The best departure on each of the next other days, in date order. */
  others: Scored[];
  current: CurrentRank;
  /** Whether the viewer's own departure is close enough to the best to keep. */
  asGood: boolean;
  /** Whether a stop's answer held no hours, so no departure could be compared. */
  unforecast: boolean;
  /** Whether a departure was left out for reaching an hour the forecast is incomplete for. */
  weatherUnknown: boolean;
}

const byScore = (a: Scored, b: Scored) =>
  Math.abs(a.score - b.score) < TIE ? a.at - b.at : a.score - b.score;

const dayOf = (instant: number) => localDay(new Date(instant));

/**
 * When to leave for a trip driven by `timeline`, each later day leaving at its own time of day
 * (`leaveAt`, as `stopTimes` takes it), from each stop's hours of the forecast (in stop order):
 * the departures `candidateDepartures` offers whose whole trip the forecast holds
 * and scores, and the viewer's own (`departure`, null without one), ranked by the weather on the
 * way, ties going to the earlier.
 */
export function departureAdvice({
  timeline,
  hours,
  departure,
  now,
  leaveAt = [],
}: {
  timeline: TimelineStop[];
  hours: TimedWeather[][];
  departure: number | null;
  now: number;
  leaveAt?: readonly (string | null)[];
}): Advice {
  if (hours.some((stop) => stop.length === 0)) {
    return {
      best: null,
      others: [],
      current: null,
      asGood: false,
      unforecast: true,
      weatherUnknown: false,
    };
  }
  const end = forecastEnd(hours);
  const score = departureScorer(timeline, hours, leaveAt);
  const candidates = end === null ? [] : candidateDepartures(now, end);
  const results = candidates.map((at) => ({ at, score: score(at) }));
  const weatherUnknown = results.some((entry) => entry.score === "weatherUnknown");
  const scored = results.filter((entry): entry is Scored => typeof entry.score === "number");

  // A departure later this hour is still the viewer's own, though no candidate starts before
  // the next full hour.
  const own = departure !== null && departure >= now ? departure : null;
  const ownScore = own === null ? null : score(own);
  if (own !== null && typeof ownScore === "number" && !scored.some((entry) => entry.at === own)) {
    scored.push({ at: own, score: ownScore });
  }
  const ranked = scored.toSorted(byScore);
  const best = ranked[0] ?? null;

  let current: CurrentRank = null;
  if (own !== null && ownScore !== null) {
    current =
      typeof ownScore !== "number"
        ? { kind: ownScore }
        : {
            kind: "ranked",
            at: own,
            rank: ranked.findIndex((entry) => entry.at === own) + 1,
            of: ranked.length,
            score: ownScore,
          };
  }

  const bestDay = best ? dayOf(best.at) : null;
  const bestByDay = new Map<string, Scored>();
  for (const entry of ranked) {
    const day = dayOf(entry.at);
    if (day !== bestDay && !bestByDay.has(day)) bestByDay.set(day, entry);
  }
  const others = [...bestByDay]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .slice(0, OTHER_DAYS)
    .map(([, entry]) => entry);

  const yours = current?.kind === "ranked" ? current : null;
  const asGood = best !== null && yours !== null && aboutAsGood(yours.score, best.score);
  return { best, others, current, asGood, unforecast: false, weatherUnknown };
}

export type AdviceText = Translate<
  | "trip.adviceNone"
  | "trip.adviceNoneWeatherUnknown"
  | "trip.adviceUnforecast"
  | "trip.adviceBest"
  | "trip.adviceBetter"
  | "trip.adviceAsGood"
  | "trip.adviceYoursBest"
  | "trip.adviceBeyond"
  | "trip.adviceWeatherUnknown"
  | "trip.adviceWhen"
  | "trip.adviceClear"
  | "trip.adviceMixed"
  | "trip.adviceRough"
  | "trip.leaveAt"
>;

const VERDICT_TEXT = {
  clear: "trip.adviceClear",
  mixed: "trip.adviceMixed",
  rough: "trip.adviceRough",
} as const;

/** The advice in words: one sentence, then the departures offered, each with a word on its
 * weather and, unless it is the viewer's own, a label for leaving then. */
export function adviceView(advice: Advice, t: AdviceText, timeZone?: string) {
  const { best, current } = advice;
  if (advice.unforecast) return { sentence: t("trip.adviceUnforecast"), options: [] };
  if (!best) {
    const sentence = advice.weatherUnknown
      ? t("trip.adviceNoneWeatherUnknown")
      : t("trip.adviceNone");
    return { sentence, options: [] };
  }
  const when = (at: number) =>
    t("trip.adviceWhen", { day: instantDay(at, timeZone), time: clockTime(at, timeZone) });
  const bestWhen = when(best.at);
  let sentence: string;
  if (current?.kind === "beyond") sentence = t("trip.adviceBeyond", { when: bestWhen });
  else if (current?.kind === "weatherUnknown") {
    sentence = t("trip.adviceWeatherUnknown", { when: bestWhen });
  } else if (current?.kind === "ranked") {
    const rank = { when: bestWhen, rank: current.rank, count: current.of };
    if (current.rank === 1) sentence = t("trip.adviceYoursBest", rank);
    else sentence = advice.asGood ? t("trip.adviceAsGood", rank) : t("trip.adviceBetter", rank);
  } else sentence = t("trip.adviceBest", { when: bestWhen });
  const own = current?.kind === "ranked" ? current : null;
  const options = [best, ...advice.others].map((entry) => ({
    id: String(entry.at),
    at: entry.at,
    when: when(entry.at),
    verdict: t(VERDICT_TEXT[verdictOf(entry.score)]),
    // The viewer's own departure is already set; a button for it would do nothing.
    current: entry.at === own?.at,
    leaveLabel: t("trip.leaveAt", { when: when(entry.at) }),
  }));
  return { sentence, options };
}
