import { clockTime, instantDate, instantDay, weekdayTime } from "@/i18n/format";
import type { Stop } from "@/trip/stops";
import type { StopTimes, TimelineStop } from "@/trip/timeline";
import { durationText, type StopRow, stopName, type TripText } from "@/trip/trip-workspace.helpers";

/** A row of a day's list, headed by its date when the date changes within the day. */
type DayRow = StopRow & { heading: string | null };

/** The first and last stop of each day of driving, the night's stop closing one day and
 * opening the next. */
function dayBounds(timeline: TimelineStop[]): [number, number][] {
  const nights = timeline.flatMap((stop, index) => (stop.overnight ? [index] : []));
  const starts = [0, ...nights];
  const ends = [...nights, timeline.length - 1];
  return starts.map((start, day) => [start, ends[day] ?? start]);
}

/** The date heading of each row of a day: whenever its arrival's date differs from the row
 * before it in the same day, the day's first row compared with `opened` (when the day starts),
 * or null to head the first row too. */
function rowHeadings(
  arrivals: number[],
  opened: number | null,
  timeZone?: string,
): (string | null)[] {
  return arrivals.map((arrival, index) => {
    const previous = index === 0 ? opened : (arrivals[index - 1] ?? null);
    return previous !== null && instantDate(previous, timeZone) === instantDate(arrival, timeZone)
      ? null
      : instantDay(arrival, timeZone);
  });
}

/** "Night in Lyon · leaves Mon 10:00" where a day ends, or null where the car leaves as soon as
 * it gets in (a long stretch, such as a ferry, ran past the morning). */
function nightLine(
  place: string,
  arrival: number | undefined,
  leaves: number | null | undefined,
  timed: boolean,
  t: TripText,
  timeZone?: string,
): string | null {
  if (!timed) return t("trip.nightIn", { place });
  if (leaves == null || leaves === arrival) return null;
  return t("trip.nightInLeaves", { place, ...weekdayTime(leaves, timeZone) });
}

/**
 * The stops split into the days of driving `timeline` gives them, each with its heading, from →
 * to, distance and driving time, the times it leaves and arrives (with `times`), the night that
 * ends it and its `rows` (`stopRows`' for the same stops). A trip of one day has no header, its
 * rows dated as one list. A day after the first opens with the previous night's stop again, at
 * the time it leaves and without its weather, which the day before shows.
 */
export function tripDays(
  stops: Stop[],
  timeline: TimelineStop[],
  times: StopTimes | null,
  rows: StopRow[],
  t: TripText,
  timeZone?: string,
) {
  const bounds = dayBounds(timeline);
  const single = bounds.length === 1;
  return bounds.map(([first, last], day) => {
    const leaves = times ? (day === 0 ? times.arrivals[0] : times.leaves[first]) : undefined;
    const dayRows = rows.slice(first, last + 1).map((row, index) =>
      index === 0 && day > 0
        ? {
            ...row,
            time: leaves == null ? null : clockTime(leaves, timeZone),
            weather: null,
            note: null,
          }
        : row,
    );
    const arrivals = times ? times.arrivals.slice(first, last + 1) : null;
    const headings = arrivals
      ? rowHeadings(
          leaves == null ? arrivals : [leaves, ...arrivals.slice(1)],
          single ? null : (leaves ?? null),
          timeZone,
        )
      : [];
    const start = stops[first];
    const end = stops[last];
    const header =
      single || !start || !end
        ? null
        : {
            title:
              leaves == null
                ? t("trip.drivingDay", { day: day + 1 })
                : t("trip.dayHeading", { day: day + 1, date: instantDay(leaves, timeZone) }),
            route: t("trip.dayRoute", { from: stopName(start, t), to: stopName(end, t) }),
            drive: t("trip.dayDrive", {
              km: end.km - start.km,
              duration: durationText(end.seconds - start.seconds, t),
            }),
            times:
              leaves == null || !times
                ? null
                : t("trip.dayTimes", {
                    leaves: clockTime(leaves, timeZone),
                    arrives: clockTime(times.arrivals[last] ?? leaves, timeZone),
                  }),
          };
    const endsAtNight = last < stops.length - 1 && end !== undefined;
    return {
      key: `day-${day + 1}`,
      label: single ? t("trip.stops") : t("trip.dayStops", { day: day + 1 }),
      header,
      rows: dayRows.map((row, index): DayRow => ({ ...row, heading: headings[index] ?? null })),
      night: endsAtNight
        ? nightLine(
            stopName(end, t),
            times?.arrivals[last],
            times?.leaves[last],
            times !== null,
            t,
            timeZone,
          )
        : null,
    };
  });
}

export type TripDay = ReturnType<typeof tripDays>[number];
