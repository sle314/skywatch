import type { Translate } from "@/i18n";
import { listText } from "@/i18n/format";
import { HOUR_SECONDS } from "@/shared/clock";
import {
  type ColumnReport,
  type TripFigures,
  WET_MARGIN_SECONDS,
} from "@/trip/comparison/column-summary.helpers";
import { aboutAsGood } from "@/trip/departure/departure-advice.helpers";
import { durationText, type TripText } from "@/trip/trip-text";

type Measured = TripFigures & { weather: number; wetSeconds: number; doorSeconds: number };
interface Entry {
  key: string;
  figures: Measured;
}

/** What sets trips apart, in the order it counts: the weather first, as the site is for it. */
const STEPS = [
  {
    reason: "weather",
    value: (f: Measured) => f.weather,
    near: (worse: number, better: number) => aboutAsGood(worse, better),
  },
  {
    reason: "wet",
    value: (f: Measured) => f.wetSeconds,
    near: (worse: number, better: number) => worse - better < WET_MARGIN_SECONDS,
  },
  {
    reason: "door",
    value: (f: Measured) => f.doorSeconds,
    near: (worse: number, better: number) => worse - better < HOUR_SECONDS,
  },
  {
    reason: "days",
    value: (f: Measured) => f.days,
    near: (worse: number, better: number) => worse === better,
  },
] as const;
type Reason = (typeof STEPS)[number]["reason"];

interface Pick {
  key: string;
  reason: Reason;
  /** The closest trip it was told apart from. */
  against: string;
  /** How far apart the two are on that step. */
  gap: number;
}

/** Drops, step by step, the trips clearly worse (or, for the worst, clearly better) than the
 * leader, until one is left; the trips still about even when more than one survives every step. */
function narrow(entries: Entry[], worst: boolean): { pick: Pick } | { tied: string[] } {
  let left = entries;
  for (const step of STEPS) {
    const values = left.map((entry) => step.value(entry.figures));
    const leader = worst ? Math.max(...values) : Math.min(...values);
    const kept = left.filter((entry) => {
      const value = step.value(entry.figures);
      return worst ? step.near(leader, value) : step.near(value, leader);
    });
    const [only] = kept;
    if (kept.length === 1 && only) {
      const distance = (entry: Entry) => Math.abs(step.value(entry.figures) - leader);
      const against = left
        .filter((entry) => entry !== only)
        .reduce((closest, entry) => (distance(entry) < distance(closest) ? entry : closest));
      return {
        pick: { key: only.key, reason: step.reason, against: against.key, gap: distance(against) },
      };
    }
    left = kept;
  }
  return { tied: left.map((entry) => entry.key) };
}

/** The weather a trip is described by: its rain or snow when weighed on wet driving. */
function worstStretchOf(entries: Entry[], key: string, reason: "weather" | "wet") {
  const figures = entries.find((entry) => entry.key === key)?.figures;
  return (reason === "wet" ? figures?.worstWet : figures?.worst) ?? null;
}

/** A trip named worst for its rain or snow must have clearly more than every other, the best too. */
function wettestByFar(entries: Entry[], key: string) {
  const wet = (entry: Entry) => entry.figures.wetSeconds;
  const own = entries.find((entry) => entry.key === key);
  return (
    own !== undefined &&
    entries.every((entry) => entry.key === key || wet(own) - wet(entry) >= WET_MARGIN_SECONDS)
  );
}

const measured = (figures: TripFigures | null): figures is Measured =>
  figures !== null &&
  figures.weather !== null &&
  figures.wetSeconds !== null &&
  figures.doorSeconds !== null;

/** The one trip best overall (or the trips tied for it) and, among three or more, the one
 * clearly worst for its weather; null while any column loads or fewer than two trips have a
 * departure and a forecast for the whole drive. `beaten` is what the runner-up meets when no
 * worst is named; `left` are the trips that can't be weighed. */
export function overallVerdict(reports: Record<string, ColumnReport>) {
  const all = Object.entries(reports);
  if (all.some(([, report]) => report.loading)) return null;
  const entries = all.flatMap(([key, { figures }]) =>
    measured(figures) ? [{ key, figures }] : [],
  );
  if (entries.length < 2) return null;
  const top = narrow(entries, false);
  const best = "pick" in top ? top.pick : null;
  const tied = "tied" in top ? top.tied : [];
  const bottom = entries.length > 2 ? narrow(entries, true) : null;
  const worst = bottom && "pick" in bottom ? bottom.pick : null;
  const clearlyWorst =
    worst &&
    worst.key !== best?.key &&
    !tied.includes(worst.key) &&
    (worst.reason === "weather" || (worst.reason === "wet" && wettestByFar(entries, worst.key)))
      ? {
          key: worst.key,
          reason: worst.reason,
          stretch: worstStretchOf(entries, worst.key, worst.reason),
        }
      : null;
  // With no worse trip named, the one beaten on its weather says what it meets instead.
  const beaten =
    best && !clearlyWorst && (best.reason === "weather" || best.reason === "wet")
      ? { key: best.against, stretch: worstStretchOf(entries, best.against, best.reason) }
      : null;
  return {
    best,
    /** How many trips the best was weighed against. */
    rivals: entries.length - 1,
    tied,
    worst: clearlyWorst,
    beaten: beaten?.stretch ? { key: beaten.key, stretch: beaten.stretch } : null,
    left: all.flatMap(([key, { figures }]) => (measured(figures) ? [] : [key])),
  };
}

export type Verdict = NonNullable<ReturnType<typeof overallVerdict>>;

export type VerdictText = TripText &
  Translate<
    | `trip.compare.verdict.best.${Reason}`
    | "trip.compare.verdict.worst"
    | "trip.compare.verdict.worstStretch"
    | "trip.compare.verdict.beaten"
    | "trip.compare.verdict.even"
    | "trip.compare.verdict.left"
  >;

/** The verdict in a sentence or three: the best trip and why, the worst (or the beaten trip's
 * weather) and why, and the trips left out. */
export function verdictSentences(
  verdict: Verdict,
  reports: Record<string, ColumnReport>,
  t: VerdictText,
) {
  const label = (key: string) => reports[key]?.label ?? "";
  const sentences: string[] = [];
  const { best, worst } = verdict;
  sentences.push(
    best
      ? t(`trip.compare.verdict.best.${best.reason}`, {
          trip: label(best.key),
          other: label(best.against),
          rivals: verdict.rivals,
          time: durationText(best.gap, t),
        })
      : t("trip.compare.verdict.even", { trips: listText(verdict.tied.map(label)) }),
  );
  if (worst) {
    sentences.push(
      worst.stretch
        ? t("trip.compare.verdict.worstStretch", {
            trip: label(worst.key),
            kind: worst.stretch.kind,
            time: durationText(worst.stretch.seconds, t),
            place: worst.stretch.place,
          })
        : t("trip.compare.verdict.worst", { trip: label(worst.key) }),
    );
  }
  if (verdict.beaten) {
    const { key, stretch } = verdict.beaten;
    sentences.push(
      t("trip.compare.verdict.beaten", {
        trip: label(key),
        kind: stretch.kind,
        time: durationText(stretch.seconds, t),
        place: stretch.place,
      }),
    );
  }
  if (verdict.left.length > 0) {
    sentences.push(
      t("trip.compare.verdict.left", {
        trips: listText(verdict.left.map(label)),
        count: verdict.left.length,
      }),
    );
  }
  return sentences.join(" ");
}
