import { clockTime, instantDate, instantDay, weekdayTime } from "@/i18n/format";
import { uniformHours } from "@/trip/drive-days.helpers";
import { holdsNight, type SetAsideNight, type Stop } from "@/trip/stops";
import { OVERRUN, type StopTimes, type TimelineStop } from "@/trip/timeline";
import { DRIVE_HOURS } from "@/trip/trip-url";
import { durationText, type StopRow, stopName, type TripText } from "@/trip/trip-workspace.helpers";

/** A row of a day's list, headed by its date when the date changes within the day, with its
 * button to spend the night there. */
type DayRow = StopRow & { heading: string | null; night: ReturnType<typeof nightChoice> };

/** The first and last stop of each day of driving, the night's stop closing one day and
 * opening the next. */
export function dayBounds(timeline: TimelineStop[]): [number, number][] {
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
 * it gets in (a long stretch, such as a ferry, ran past the morning), unless the visitor chose
 * that night. */
function nightLine(
  place: string,
  arrival: number | undefined,
  leaves: number | null | undefined,
  { timed, chosen }: { timed: boolean; chosen: boolean },
  t: TripText,
  timeZone?: string,
): string | null {
  if (!timed) return t("trip.nightIn", { place });
  if (leaves == null || (leaves === arrival && !chosen)) return null;
  return t("trip.nightInLeaves", { place, ...weekdayTime(leaves, timeZone) });
}

const HOUR_SECONDS = 3600;

/** The hours day `day` (from 0) may drive before it is a long day: its own hours and the tenth
 * the hours' night may run past them, or the most a day drives when there are no hours. */
function dayReach(drive: number[], day: number) {
  const hours = drive[day] ?? drive.at(-1);
  return hours === undefined ? DRIVE_HOURS.max : hours * OVERRUN;
}

/** A row's button to spend the night at its stop, or drop that night; none where no night can
 * be spent. */
function nightChoice(stop: Stop, pressed: boolean, canChoose: boolean, t: TripText) {
  if (!holdsNight(stop)) return null;
  return {
    pressed,
    disabled: !pressed && !canChoose,
    label: t("trip.nightChoose", { place: stop.name }),
    text: pressed ? t("trip.nightChosen") : null,
  };
}

/** A day's hours input: its day (from 1) of the trip's `days`, the hours shown, and its label;
 * or, past the days the address keeps, `fixed` text instead, as the last day kept sets them. */
function dayHoursField(drive: number[], day: number, days: number, t: TripText) {
  const last = drive.at(-1);
  const value = last === undefined ? "" : String(drive[day - 1] ?? last);
  const uniform = uniformHours({ drive, days });
  if (!uniform && day > DRIVE_HOURS.days) {
    return {
      day,
      days,
      value,
      label: null,
      unit: "",
      placeholder: "",
      fixed: t("trip.dayHoursAsLast", { hours: last ?? 0, day: DRIVE_HOURS.days }),
    };
  }
  const label = uniform
    ? days === 1
      ? t("trip.dayHoursEvery")
      : t("trip.dayHoursEveryFrom", { day })
    : day === DRIVE_HOURS.days && days > day
      ? t("trip.dayHoursOnAndAfter", { day })
      : t("trip.dayHoursOn", { day });
  return {
    day,
    days,
    value,
    label,
    unit: t(uniform ? "trip.dayHoursUnitEvery" : "trip.dayHoursUnit"),
    placeholder: uniform ? t("trip.dayHoursNonStop") : "",
    fixed: null,
  };
}

export type DayHoursField = ReturnType<typeof dayHoursField>;

/**
 * The stops split into the days of driving `timeline` gives them, each with its heading, from →
 * to, distance and driving time, the times it leaves and arrives (with `times`), the night that
 * ends it, the hours input that sets its driving (`drive` the address's hours) and its `rows`
 * (`stopRows`' for the same stops). A trip of one day has a slim header, its driving and hours
 * alone, and its rows dated as one list. A day after the first opens with the previous night's
 * stop again, at the time it leaves and without its weather, which the day before shows.
 * `nights` are the stops chosen to end a day at (indexes), and `canChoose` whether another may
 * be: a town, stop on the way or night's own stop gets a button to choose or drop it, and a
 * day ending at one says how to drop it, and warns when it drives longer than its hours.
 */
export function tripDays(
  stops: Stop[],
  timeline: TimelineStop[],
  times: StopTimes | null,
  rows: StopRow[],
  drive: number[],
  { nights, canChoose }: { nights: number[]; canChoose: boolean },
  t: TripText,
  timeZone?: string,
) {
  const bounds = dayBounds(timeline);
  const choice = (stop: Stop | undefined, index: number) =>
    stop ? nightChoice(stop, nights.includes(index), canChoose, t) : null;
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
            night: null,
          }
        : { ...row, night: choice(stops[first + index], first + index) },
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
    const named = !single && start !== undefined && end !== undefined;
    const endsAtNight = last < stops.length - 1 && end !== undefined;
    const seconds = (end?.seconds ?? 0) - (start?.seconds ?? 0);
    const chosenEnd = endsAtNight && nights.includes(last);

    const header = {
      slim: single,
      title: single
        ? null
        : leaves == null
          ? t("trip.drivingDay", { day: day + 1 })
          : t("trip.dayHeading", { day: day + 1, date: instantDay(leaves, timeZone) }),
      route: named ? t("trip.dayRoute", { from: stopName(start, t), to: stopName(end, t) }) : null,
      drive: t("trip.dayDrive", {
        km: (end?.km ?? 0) - (start?.km ?? 0),
        duration: durationText(seconds, t),
      }),
      times:
        single || leaves == null || !times
          ? null
          : t("trip.dayTimes", {
              leaves: clockTime(leaves, timeZone),
              arrives: clockTime(times.arrivals[last] ?? leaves, timeZone),
            }),
      hours: dayHoursField(drive, day + 1, bounds.length, t),
      longDay:
        chosenEnd && seconds > dayReach(drive, day) * HOUR_SECONDS
          ? t("trip.longDay", { duration: durationText(seconds, t) })
          : null,
    };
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
            { timed: times !== null, chosen: chosenEnd },
            t,
            timeZone,
          )
        : null,
      removeNight:
        chosenEnd && end
          ? {
              index: last,
              place: stopName(end, t),
              duration: durationText(seconds, t),
              label: t("trip.removeNight", { place: stopName(end, t) }),
            }
          : null,
    };
  });
}

export type TripDay = ReturnType<typeof tripDays>[number];

/** Why each chosen night set aside ends no day. */
export function setAsideNotes(setAside: SetAsideNight[], t: TripText) {
  return setAside.map(({ night, reason, offRoadKm }, index) => {
    const place = night.place.name;
    return {
      key: `${index}:${night.place.latitude},${night.place.longitude}`,
      night,
      removeLabel: t("trip.removeNight", { place }),
      text:
        reason === "offRoute"
          ? t("trip.nightOffRoute", { place, km: offRoadKm })
          : t(reason === "atStart" ? "trip.nightAtStart" : "trip.nightAtEnd", { place }),
    };
  });
}

/** For each day, what the settings' row for it says when it ends at a chosen night: its driving
 * to there, and its input's label, as its hours still decide how far it may run before. */
export function chosenDayRows(days: TripDay[], t: TripText) {
  return days.map((day, index) => {
    const end = day.removeNight;
    if (!end) return null;
    return {
      index: end.index,
      text: t("trip.driveEndsAt", { place: end.place, duration: end.duration }),
      inputLabel: t("trip.driveDayHoursChosen", { day: index + 1, place: end.place }),
      removeLabel: end.label,
    };
  });
}
