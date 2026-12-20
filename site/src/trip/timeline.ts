import { laterDate } from "@/i18n/format";
import type { Stop } from "@/trip/stops";
import { DRIVE_HOURS, departureInstant, wallTime } from "@/trip/trip-url";

/** A stop on the trip's days of driving. */
export interface TimelineStop {
  /** Driving time from the start. */
  seconds: number;
  /** The day of driving it is reached on, 0 for the first. */
  day: number;
  /** Whether that day ends here, the night spent before driving on. */
  overnight: boolean;
}

/** How far past a day's hours it may run to reach a stop rather than end at an earlier one. */
export const OVERRUN = 1.1;

/** How much of a day's hours it may run past them to spend the night at a town, when none is
 * within them. */
const LATE_TOWN = 1.5;

const HOUR_SECONDS = 3600;

const isTown = (stop: Pick<Stop, "kind">) => stop.kind !== "mark";

/** Where the day starting at stop `from` ends, so the night is at a town wherever one is near: the
 * last town reached within its hours (+10%), when at least halfway through them or within the
 * last hour; else the first town after, within half its hours more; else the last km mark within
 * them, or the next stop, so each day gets somewhere. */
function nightStop(stops: Pick<Stop, "kind" | "seconds">[], from: number, hours: number): number {
  const start = stops[from]?.seconds ?? 0;
  const after = (share: number) => start + hours * share * HOUR_SECONDS;
  const reach = after(OVERRUN);
  const earliestTown = Math.min(after(0.5), after(1) - HOUR_SECONDS);
  const ahead = stops.map((stop, index) => ({ ...stop, index })).slice(from + 1);
  const within = ahead.filter((stop) => stop.seconds <= reach);
  const town = within.findLast((stop) => isTown(stop) && stop.seconds >= earliestTown);
  const nextTown = ahead.find((stop) => stop.seconds > reach && isTown(stop));
  const lateTown = nextTown && nextTown.seconds <= after(LATE_TOWN) ? nextTown : undefined;
  return (town ?? lateTown ?? within.at(-1))?.index ?? from + 1;
}

/**
 * Each stop's day of driving, with `drive` the hours driven each day (the last repeating for
 * later days; none for driving without stops) and `nights` the stops chosen to end a day at,
 * in route order. Each day ends at the next chosen night when it is within a day's most driving
 * (`DRIVE_HOURS.max`), however far past the day's hours; else at the hours' night, a town near
 * the day's hours (a km mark only when none is, see `nightStop`), never past that chosen night.
 * Without hours, the days end at the chosen nights alone.
 */
export function driveDays(
  stops: Pick<Stop, "kind" | "seconds">[],
  drive: number[],
  nights: number[] = [],
): TimelineStop[] {
  const timeline = stops.map((stop) => ({ seconds: stop.seconds, day: 0, overnight: false }));
  const last = drive.at(-1);
  const end = stops.length - 1;
  if (last === undefined && nights.length === 0) return timeline;
  let from = 0;
  let day = 0;
  while (from < end) {
    const chosen = nights.find((night) => night > from);
    const withinADay = (index: number) =>
      (stops[index]?.seconds ?? 0) - (stops[from]?.seconds ?? 0) <= DRIVE_HOURS.max * HOUR_SECONDS;
    const reached = chosen !== undefined && (last === undefined || withinADay(chosen));
    const hoursNight = last === undefined ? end : nightStop(stops, from, drive[day] ?? last);
    const night = reached ? chosen : Math.min(hoursNight, chosen ?? end);
    for (let index = from + 1; index <= night; index += 1) {
      const entry = timeline[index];
      if (entry) entry.day = day;
    }
    const entry = timeline[night];
    if (entry && night < end) entry.overnight = true;
    from = night;
    day += 1;
  }
  return timeline;
}

/** When the car gets to each stop and leaves each night's stop (null for the other stops). */
export interface StopTimes {
  arrivals: number[];
  leaves: (number | null)[];
}

/** The trip's instants, leaving at `departure` and driving by `timeline`. Each day of driving
 * starts the first time after the previous day's start that the viewer's clock shows the
 * departure's time of day (so a day the clocks change on keeps it), or when the car reached the
 * night's stop, if that is later. */
export function stopTimes(timeline: TimelineStop[], departure: number): StopTimes {
  const wall = wallTime(new Date(departure));
  const date = wall.slice(0, 10);
  const time = wall.slice(11);
  let dayStart = departure;
  let dayFrom = 0;
  let day = 0;
  const arrivals: number[] = [];
  const leaves: (number | null)[] = [];
  for (const stop of timeline) {
    const arrival = dayStart + (stop.seconds - dayFrom) * 1000;
    arrivals.push(arrival);
    if (!stop.overnight) {
      leaves.push(null);
      continue;
    }
    // A day an overrun (a ferry) started past its morning: the next starts the morning after,
    // not straight on arriving that night.
    let planned: number;
    do {
      day += 1;
      planned = departureInstant(`${laterDate(date, day)}T${time}`) ?? arrival;
    } while (planned <= dayStart);
    dayStart = Math.max(planned, arrival);
    dayFrom = stop.seconds;
    leaves.push(dayStart);
  }
  return { arrivals, leaves };
}
