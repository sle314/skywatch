import { laterDate } from "@/i18n/format";
import type { Stop } from "@/trip/stops";
import { departureInstant, wallTime } from "@/trip/trip-url";

/** A stop on the trip's days of driving. */
export interface TimelineStop {
  /** Driving time from the start. */
  seconds: number;
  /** The day of driving it is reached on, 0 for the first. */
  day: number;
  /** Whether that day ends here, the night spent before driving on. */
  overnight: boolean;
}

/** How far past a day's hours it may run: to the destination rather than a night short of it,
 * and before it counts as a long day. */
export const OVERRUN = 1.1;

/** Each stop's day of driving, a day ending at each of the `overnights` (stop indexes, in route
 * order) but the last stop. */
export function dayTimeline(stops: Pick<Stop, "seconds">[], overnights: number[]): TimelineStop[] {
  let day = 0;
  return stops.map((stop, index) => {
    const entry = { seconds: stop.seconds, day, overnight: false };
    if (overnights.includes(index) && index < stops.length - 1) {
      entry.overnight = true;
      day += 1;
    }
    return entry;
  });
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
