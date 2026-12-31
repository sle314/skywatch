import { laterDate } from "@/i18n/format";
import { HOUR_MS } from "@/shared/clock";
import { departureInstant, wallTime } from "@/trip/address/trip-url";
import { type Breaks, breakSeconds } from "@/trip/days/breaks";
import type { Stop } from "@/trip/stops/stops";

/** A stop on the trip's days of driving. */
export interface TimelineStop {
  /** Driving time from the start. */
  seconds: number;
  /** The breaks taken on its day before reaching it. */
  breaks: number;
  /** The day of driving it is reached on, 0 for the first. */
  day: number;
  /** Whether that day ends here, the night spent before driving on. */
  overnight: boolean;
  /** Whether the day ending here crossed by ferry, so its night may have been spent on board. */
  ferry: boolean;
}

/** A ferry crossing, in seconds of driving from the start. */
export interface FerrySpan {
  fromSeconds: number;
  toSeconds: number;
}

/** How far past a day's hours it may run: to the destination rather than a night short of it,
 * and before it counts as a long day. */
export const OVERRUN = 1.1;

/** How much of a day's hours it may run past them to spend the night at the town nearest them. */
export const LATE_TOWN = 1.5;

/** The time from `from` to `to` (seconds from the start) not spent on a ferry. */
function drivenOnly(from: number, to: number, ferries: readonly FerrySpan[]): number {
  const aboard = ferries.reduce(
    (sum, { fromSeconds, toSeconds }) =>
      sum + Math.max(0, Math.min(to, toSeconds) - Math.max(from, fromSeconds)),
    0,
  );
  return to - from - aboard;
}

/** Each stop's day of driving, a day ending at each of the `overnights` (stop indexes, in route
 * order) but the last stop, whether that day crossed any of the `ferries`, and the `breaks` taken
 * on its day before it, counted afresh each day from the driving alone, not time on board. */
export function dayTimeline(
  stops: Pick<Stop, "seconds">[],
  overnights: number[],
  ferries: readonly FerrySpan[] = [],
  breaks: Breaks | null = null,
): TimelineStop[] {
  let day = 0;
  let dayFrom = stops[0]?.seconds ?? 0;
  return stops.map((stop, index) => {
    const entry = {
      seconds: stop.seconds,
      breaks: breaks ? breakSeconds(drivenOnly(dayFrom, stop.seconds, ferries), breaks) : 0,
      day,
      overnight: false,
      ferry: false,
    };
    if (overnights.includes(index) && index < stops.length - 1) {
      entry.overnight = true;
      entry.ferry = ferries.some(
        ({ fromSeconds, toSeconds }) => fromSeconds < stop.seconds && toSeconds > dayFrom,
      );
      day += 1;
      dayFrom = stop.seconds;
    }
    return entry;
  });
}

/** The first and last stop of each day of driving, the night's stop closing one day and
 * opening the next. */
export function dayBounds(timeline: TimelineStop[]): [number, number][] {
  const nights = timeline.flatMap((stop, index) => (stop.overnight ? [index] : []));
  const starts = [0, ...nights];
  const ends = [...nights, timeline.length - 1];
  return starts.map((start, day) => [start, ends[day] ?? start]);
}

/** The driving from stop `from` to stop `to` (indexes). */
export const spanSeconds = (stops: Pick<Stop, "seconds">[], from: number, to: number) =>
  (stops[to]?.seconds ?? 0) - (stops[from]?.seconds ?? 0);

/** When the car gets to each stop and leaves each night's stop (null for the other stops). */
export interface StopTimes {
  arrivals: number[];
  leaves: (number | null)[];
}

/** The shortest night before a day leaves at its own time: a day arriving later than this before
 * that time leaves this long after arriving instead. */
export const MIN_REST_HOURS = 6;
const MIN_REST_MS = MIN_REST_HOURS * HOUR_MS;

/**
 * The trip's instants, leaving at `departure` and driving by `timeline`, its breaks taken on the
 * way. Each later day of driving
 * leaves at its own time of day (`leaveAt`, from day 2; null or past it the departure's), on
 * the viewer's clock (so a day the clocks change on keeps it), on the first date after the
 * previous day's own date that puts it after the previous start: or `MIN_REST_MS` after the car
 * reached the night's stop, if that is later. After a day that crossed by ferry (the rest had
 * on board) the next leaves on arrival instead, if that is later, and its own date is then the
 * arrival's.
 */
export function stopTimes(
  timeline: TimelineStop[],
  departure: number,
  leaveAt: readonly (string | null)[] = [],
): StopTimes {
  const time = wallTime(new Date(departure)).slice(11);
  let dayStart = departure;
  // The date a day was planned for: a start the rest pushed past midnight keeps its date.
  let dayDate = wallTime(new Date(departure)).slice(0, 10);
  let dayFrom = 0;
  let day = 0;
  const arrivals: number[] = [];
  const leaves: (number | null)[] = [];
  for (const stop of timeline) {
    const arrival = dayStart + (stop.seconds - dayFrom + stop.breaks) * 1000;
    arrivals.push(arrival);
    if (!stop.overnight) {
      leaves.push(null);
      continue;
    }
    day += 1;
    const own = leaveAt[day - 1] ?? null;
    const plannedOn = (date: string) => departureInstant(`${date}T${own ?? time}`);
    let date = laterDate(dayDate, 1);
    let planned = plannedOn(date);
    while (planned !== null && planned <= dayStart) {
      date = laterDate(date, 1);
      planned = plannedOn(date);
    }
    planned ??= arrival;
    const { ferry } = stop;
    const onArrival = ferry && arrival > planned;
    dayStart = Math.max(planned, arrival + (ferry ? 0 : MIN_REST_MS));
    dayDate = onArrival ? wallTime(new Date(arrival)).slice(0, 10) : date;
    dayFrom = stop.seconds;
    leaves.push(dayStart);
  }
  return { arrivals, leaves };
}
