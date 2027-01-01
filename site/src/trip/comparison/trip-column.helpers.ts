import type { Translate } from "@/i18n";
import { clockTime } from "@/i18n/format";
import { DRIVE_HOURS, type TripSettings, tripSettings } from "@/trip/address/trip-url";
import type { ColumnEdits } from "@/trip/comparison/column-edits.helpers";
import {
  BEST_LINES,
  type BestMarks,
  type ColumnReport,
  SUMMARY_LINES,
  type SummaryText,
  tripSummary,
} from "@/trip/comparison/column-summary.helpers";
import { departureState, isStale, movedToNextDay } from "@/trip/comparison/comparison.helpers";
import { placesOf, samePlaces } from "@/trip/places/trip-places.helpers";
import type { TripDays } from "@/trip/stops/use-trip-days";
import type { TripPlan } from "@/trip/use-trip-plan";
import { type StatusText, statusNotes } from "@/trip/views/route-status.helpers";

export type ColumnText = SummaryText &
  StatusText &
  Translate<
    | "trip.compare.column"
    | "trip.compare.columnRegion"
    | "trip.compare.shownAbove"
    | "trip.compare.bestTag"
    | "trip.compare.bestOverall"
    | "trip.compare.remove"
    | "trip.compare.select"
    | "trip.compare.use"
    | "trip.compare.removeShownWaits"
    | "trip.compare.removeShownStale"
    | "trip.compare.removeShownNoRoutes"
    | "trip.compare.selectNoRoutes"
    | "trip.compare.selectStale"
    | "trip.compare.selectTyped"
    | "trip.compare.selectWaiting"
    | "trip.compare.notSearched"
    | "trip.compare.searching"
    | "trip.compare.noRoute"
    | "trip.compare.alreadyLeft"
    | "trip.compare.pastForecast"
    | "trip.compare.leftAt"
    | "trip.compare.moveDay"
    | "trip.compare.cantMove"
    | "trip.retry"
    | `trip.${"notConfigured" | "badInput" | "quotaExceeded" | "tooMany" | "unavailable"}`
  >;

/** What a column shows of its trip's plan. */
type ColumnPlan = Pick<
  TripPlan,
  | "routes"
  | "route"
  | "towns"
  | "forecast"
  | "heights"
  | "stops"
  | "timeline"
  | "times"
  | "weather"
  | "departure"
  | "timeZone"
>;

interface ColumnInput {
  /** The column's place in the row, from 1. */
  number: number;
  trip: string;
  selected: boolean;
  plan: ColumnPlan;
  now: Date;
  /** Moves the trip to `next`, its departure on another day. */
  move: (next: string) => void;
  /** The trips the other columns hold, which a move never repeats. */
  held?: string[];
  /** Takes the trip out, or why it can't go now. */
  remove: { run: () => void; refused: string | null };
  /** Shows this trip in the route view's form to edit, or why the place fields stop it
   * (`selectRefusal`); null on the trip shown. */
  select: { run: () => void; refused: string | null } | null;
  /** Keeps this trip alone in the route view, ending the comparison; off on another column for
   * the reasons Edit is. */
  use: () => void;
  /** How it differs from column 1 (`columnLabels`). */
  variant: string | null;
  /** The trip's days of driving, as the route view works them out. */
  days: TripDays["days"];
  /** Its nights, hours and leaving times, once its stops are planned. */
  edits: ColumnEdits | null;
}

/** A note under a column's summary, with the one thing that may help. */
export interface ColumnNote {
  id: string;
  text: string;
  loading: boolean;
  /** Off (`run` null) when it can't help, saying why. */
  action: { text: string; run: (() => void) | null } | null;
}

/** A cell per day in the rows the columns share, the days past the last row together in its
 * cell, as a grid's shared rows can't grow for one column. */
export function dayCells<Day extends { key: string }>(days: Day[]) {
  const last = DRIVE_HOURS.days - 1;
  const cells = days.slice(0, last).map((day) => [day]);
  if (days.length > last) cells.push(days.slice(last));
  return cells.map((cell) => ({ key: cell[0]?.key ?? "", days: cell }));
}

/** Whether places typed in the fields differ from the ones waiting for Find routes, which Find
 * would then search instead. */
export const typedOverWaiting = (form: Parameters<typeof selectRefusal>[0]) =>
  form.waiting !== null && !samePlaces(form.draft, placesOf(form.waiting));

/** Why Edit places & dates is off for the place fields: places typed but not searched would be lost, and
 * places waiting for Find routes have no trip to keep as a column. */
export function selectRefusal(
  form: {
    draft: Pick<TripSettings, "from" | "vias" | "to">;
    waiting: Pick<TripSettings, "from" | "vias" | "to"> | null;
    settings: Pick<TripSettings, "from" | "vias" | "to">;
  },
  t: ColumnText,
): string | null {
  if (!samePlaces(form.draft, placesOf(form.waiting ?? form.settings))) {
    return t("trip.compare.selectTyped");
  }
  return form.waiting ? t("trip.compare.selectWaiting") : null;
}

/** A button, or why it is off, with the note's id for its description. */
function refusable(action: { run: () => void; refused: string | null }, text: string, id: string) {
  return {
    text,
    run: action.run,
    refused: action.refused ? { id, text: action.refused } : null,
    refusedId: action.refused ? id : null,
  };
}

function selectView(
  select: { run: () => void; refused: string | null },
  number: number,
  routesMissing: boolean,
  stale: boolean,
  t: ColumnText,
) {
  const refused =
    select.refused ??
    (routesMissing
      ? t("trip.compare.selectNoRoutes")
      : stale
        ? t("trip.compare.selectStale")
        : null);
  return refusable(
    { run: select.run, refused },
    t("trip.compare.select"),
    `select-refused-${number}`,
  );
}

/** The rows a column spans, which the style files spell out for Tailwind: its header, its notes,
 * each summary line and each day. */
export const COLUMN_ROWS = 2 + SUMMARY_LINES.length + DRIVE_HOURS.days;

/** A column's header, the state that stands in for its summary while it has none, its notes,
 * summary lines and days. */
export function columnView(input: ColumnInput, t: ColumnText) {
  const { number, trip, selected, plan, now } = input;
  const label = t("trip.compare.column", { number });
  const { variant } = input;
  const { routes, route, stops } = plan;
  const blocking =
    routes.status === "idle"
      ? { text: t("trip.compare.notSearched"), retry: null, loading: false }
      : routes.status === "loading"
        ? { text: t("trip.compare.searching"), retry: null, loading: true }
        : routes.status === "failed"
          ? {
              text: t(`trip.${routes.error}`),
              retry: routes.error === "unavailable" ? routes.retry : null,
              loading: false,
            }
          : route === null
            ? { text: t("trip.compare.noRoute"), retry: null, loading: false }
            : null;
  const notes: ColumnNote[] = blocking
    ? [
        {
          id: "blocking",
          text: blocking.text,
          loading: blocking.loading,
          action: blocking.retry && { text: t("trip.retry"), run: blocking.retry },
        },
      ]
    : statusNotes(plan, t).flatMap((note) =>
        note.id === "heights"
          ? []
          : [
              {
                id: note.id,
                text: note.text,
                loading: note.loading,
                action: note.retry && { text: t("trip.retry"), run: note.retry },
              },
            ],
      );
  const state = departureState(trip, now);
  const stale = isStale(trip, now);
  if (stale) {
    const moved = movedToNextDay(trip, now, input.held);
    notes.push({
      id: "departure",
      text: t(state === "left" ? "trip.compare.alreadyLeft" : "trip.compare.pastForecast"),
      loading: false,
      action: moved
        ? { text: t("trip.compare.moveDay"), run: () => input.move(moved) }
        : { text: t("trip.compare.cantMove"), run: null },
    });
  } else if (state === "started") {
    notes.push({
      id: "departure",
      text: t("trip.compare.leftAt", { time: clockTime(plan.departure, plan.timeZone) }),
      loading: false,
      action: null,
    });
  }
  const edit = input.select && selectView(input.select, number, routes.status !== "done", stale, t);
  const summary =
    !blocking && route && stops && plan.timeline.length > 0
      ? tripSummary(
          {
            stops,
            timeline: plan.timeline,
            times: plan.times,
            hours: plan.weather?.hours ?? null,
            departure: plan.departure,
            leaveAt: tripSettings(trip).leaveAt,
            distanceKm: route.distanceKm,
            timeZone: plan.timeZone,
          },
          t,
        )
      : null;
  return {
    label,
    /** How the trip differs from column 1, under its number. */
    variant,
    regionLabel: variant ? t("trip.compare.columnRegion", { number, label: variant }) : label,
    selected,
    shownAbove: selected ? t("trip.compare.shownAbove") : null,
    /** "Best overall", on the one trip the verdict picks. */
    star: null as string | null,
    best: false,
    remove: refusable(input.remove, t("trip.compare.remove"), `remove-refused-${number}`),
    select: edit,
    use: {
      text: t("trip.compare.use"),
      run: input.use,
      refusedId: edit?.refusedId ?? null,
    },
    notes,
    dayCells: dayCells(input.days),
    edits: input.edits,
    lines: summary
      ? SUMMARY_LINES.map((key) => ({
          key,
          label: t(`trip.compare.line.${key}`),
          value: summary.lines[key],
          best: null as string | null,
        }))
      : null,
    report: {
      label,
      loading: notes.some((note) => note.loading),
      figures: stale ? null : (summary?.figures ?? null),
    } satisfies ColumnReport,
  };
}

export type ColumnView = ReturnType<typeof columnView>;

/** The column with the Best tag on each line it won and, if the verdict picked it, "Best overall":
 * words, not colour alone. */
export function markBest(view: ColumnView, marks: BestMarks, key: string, t: ColumnText) {
  const won = new Set<string>(BEST_LINES.filter((line) => marks[line].includes(key)));
  const star = marks.overall === key ? t("trip.compare.bestOverall") : null;
  if ((won.size === 0 || !view.lines) && !star) return view;
  return {
    ...view,
    star,
    best: star !== null,
    lines:
      view.lines?.map((line) => ({
        ...line,
        best: won.has(line.key) ? t("trip.compare.bestTag") : null,
      })) ?? null,
  };
}
export type ColumnDay = TripDays["days"][number];
