import {
  countryName,
  instantDate,
  instantDay,
  instantTime,
  instantWeekday,
  listText,
  shortDate,
} from "@/i18n/format";
import { HOUR_SECONDS } from "@/shared/clock";
import { DRIVE_HOURS, LEAVE_DAYS } from "@/trip/address/trip-url";
import {
  joinOf,
  joinTooLong,
  type MoveShape,
  moveBackRefusal,
} from "@/trip/days/day-moves.helpers";
import { uniformHours } from "@/trip/days/drive-days.helpers";
import {
  dayBounds,
  MIN_REST_HOURS,
  OVERRUN,
  type StopTimes,
  spanSeconds,
  type TimelineStop,
} from "@/trip/days/timeline";
import { nightStay, sleepLinks } from "@/trip/nights/sleep-links.helpers";
import {
  originOf,
  otherZoneText,
  type StopRow,
  stopClock,
  stopName,
} from "@/trip/stops/stop-rows.helpers";
import { holdsNight, type SetAsideNight, type Stop } from "@/trip/stops/stops";
import { durationText, type TripText } from "@/trip/trip-text";
import { HIGHLIGHTS } from "@/weather/highlights";

/** A row of a day's list, headed by its date when the date changes within the day, with its
 * buttons to spend the night there and to move it into the day before, `highlighted` when it
 * shows weather ticked to watch for. */
type DayRow = StopRow & {
  heading: string | null;
  night: ReturnType<typeof nightChoice>;
  moveBack: ReturnType<typeof moveBackButton>;
  highlighted: boolean;
  dayKm: string | null;
};

/** How many of a day's rows bring each kind of weather ticked, kind by kind in order, with the
 * last stop judged when the forecast ends within the day, and all of it in words ("3 stops with
 * rain and 1 stop in fog; forecast until Lyon"); null when no row does. The rows hold only the
 * kinds ticked. */
function highlightCount(
  rows: Pick<StopRow, "weather" | "highlight" | "beyondForecast" | "name">[],
  t: TripText,
) {
  const kinds = HIGHLIGHTS.flatMap((type) => {
    const count = rows.filter((row) => row.highlight?.types.includes(type)).length;
    return count > 0 ? [{ type, count }] : [];
  });
  if (kinds.length === 0) return null;
  const counts = listText(
    kinds.map(({ type, count }) => t(`trip.highlightCount.${type}`, { count })),
  );
  const judged = rows.findLastIndex((row) => row.weather !== null || row.highlight !== null);
  const lastJudged = rows[judged];
  const until =
    lastJudged && rows.slice(judged + 1).some((row) => row.beyondForecast) ? lastJudged.name : null;
  return {
    kinds,
    until: until && t("trip.highlightUntil", { place: until }),
    text: until ? t("trip.highlightCountUntil", { counts, place: until }) : counts,
  };
}

/** The date heading of each row of a day: whenever its arrival's date differs from the row
 * before it in the same day, the day's first row compared with `opened` (when the day starts),
 * or null to head the first row too. */
function rowHeadings(
  arrivals: number[],
  opened: number | null,
  zones: (string | undefined)[],
): (string | null)[] {
  // Each row's date by its own clock, as its time is told; the opening one by the first row's.
  return arrivals.map((arrival, index) => {
    const previous = index === 0 ? opened : (arrivals[index - 1] ?? null);
    const before = zones[Math.max(index - 1, 0)];
    return previous !== null && instantDate(previous, before) === instantDate(arrival, zones[index])
      ? null
      : instantDay(arrival, zones[index]);
  });
}

/** Whether a day's end is a night spent there: always on an untimed trip; on a timed one unless
 * the car leaves as soon as it gets in (a ferry in past the day's time, the night spent on board)
 * and the visitor didn't choose that night. */
function showsNight(
  arrival: number | undefined,
  leaves: number | null | undefined,
  { timed, chosen }: { timed: boolean; chosen: boolean },
): boolean {
  if (!timed) return true;
  return leaves != null && (leaves !== arrival || chosen);
}

/** "Night in Lyon · leaves Mon 10:00" where a day's night is spent (`showsNight`), else null. */
function nightLine(
  place: string,
  arrival: number | undefined,
  leaves: number | null | undefined,
  spent: { timed: boolean; chosen: boolean },
  t: TripText,
  when: (instant: number) => { day: string; time: string },
): string | null {
  if (!showsNight(arrival, leaves, spent)) return null;
  if (!spent.timed || leaves == null) return t("trip.nightIn", { place });
  return t("trip.nightInLeaves", { place, ...when(leaves) });
}

const SLEEP_SITES = {
  booking: "trip.sleepBooking",
  maps: "trip.sleepMaps",
  airbnb: "trip.sleepAirbnb",
} as const;

/** Links to places to stay near a night's stop, for the nights booked, or null where no night
 * is spent. A km mark has no name to search: Google Maps alone, near its spot. */
function sleepAt(
  stop: Stop,
  arrival: number | undefined,
  leaves: number | null | undefined,
  spent: { timed: boolean; chosen: boolean },
  t: TripText,
  timeZone?: string,
) {
  if (!showsNight(arrival, leaves, spent)) return null;
  const mark = stop.kind === "mark";
  const country = countryName(stop.countryCode);
  const place = mark
    ? null
    : country && country !== stop.countryCode
      ? `${stop.name}, ${country}`
      : stop.name;
  const spot = `${stop.latitude.toFixed(4)},${stop.longitude.toFixed(4)}`;
  const name = stopName(stop, t);
  const near = String(mark);
  const stay =
    spent.timed && arrival !== undefined && leaves != null
      ? nightStay(arrival, leaves, timeZone)
      : null;
  const dates = stay
    ? { checkIn: shortDate(stay.checkIn), checkOut: shortDate(stay.checkOut) }
    : { checkIn: "", checkOut: "" };
  const mapsQuery = t("trip.sleepMapsQuery", { place: place ?? spot });
  return {
    label: t("trip.sleepIn", { place: name, near }),
    links: sleepLinks(place, stay, mapsQuery).map(({ site, href }) => ({
      site,
      href,
      text: t(SLEEP_SITES[site]),
      // Google Maps takes no dates.
      label: t("trip.sleepLinkLabel", {
        site: t(SLEEP_SITES[site]),
        place: name,
        near,
        dated: String(stay !== null && site !== "maps"),
        ...dates,
      }),
    })),
  };
}

/** The hours day `day` (from 0) may drive before it is a long day: its own hours and the tenth
 * the hours' night may run past them, or the most a day drives when there are no hours. */
function dayReach(drive: number[], day: number) {
  const hours = drive[day] ?? drive.at(-1);
  return hours === undefined ? DRIVE_HOURS.max : hours * OVERRUN;
}

/** A row's button to spend the night at its stop, or drop that night, and whether a town off
 * the route may be slept in instead (replacing a chosen night adds none, so that row always may);
 * none where no night can be spent. */
function nightChoice(stop: Stop, pressed: boolean, canChoose: boolean, t: TripText) {
  if (!holdsNight(stop)) return null;
  return {
    pressed,
    disabled: !pressed && !canChoose,
    label: t("trip.nightChoose", { place: stop.name }),
    text: pressed ? t("trip.nightChosen") : null,
    canSleepElsewhere: pressed || canChoose,
    sleepElsewhereLabel: pressed
      ? t("trip.sleepElsewhereInstead", { place: stop.name })
      : t("trip.sleepElsewhereNear", { place: stop.name }),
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

/** A day's "Leaves at" input: its day (from 1), the time it shows ("06:00", the departure's for a
 * day without its own) and its label. Only days the address keeps a time for have one: day 1 and
 * `LEAVE_DAYS` after it. */
function dayLeaveField(
  day: number,
  departure: string,
  leaveAt: readonly (string | null)[],
  t: TripText,
) {
  if (day > LEAVE_DAYS + 1) return null;
  return {
    day,
    value: day === 1 ? departure : (leaveAt[day - 2] ?? departure),
    label: t("trip.dayLeavesAt", { day }),
  };
}

export type DayLeaveField = NonNullable<ReturnType<typeof dayLeaveField>>;

/** Day `day`'s (from 1) button to join it to the day before, dropping the night between, with
 * why it can't when the joined day would drive too long; none where no join is offered. */
function joinBackButton(shape: MoveShape, day: number, t: TripText) {
  const join = joinOf(shape, day);
  const night = join && shape.stops[join.own[0]];
  if (!join || !night) return null;
  const previous = day - 1;
  return {
    label: t("trip.joinDayBack", { previous, day, place: stopName(night, t) }),
    text: t("trip.joinDayBackText", { previous }),
    refused: joinTooLong(join, shape.drive)
      ? {
          id: `day-${day}-join-refused`,
          text: t("trip.joinDayTooLong", {
            previous,
            day,
            duration: durationText(join.seconds, t),
            max: DRIVE_HOURS.max,
          }),
        }
      : null,
  };
}

/** A row's button to move its stop, and the stops before it in its day, into the day before
 * (`previous`, from 1), disabled while no night may be chosen; none where no move is offered. */
function moveBackButton(shape: MoveShape, index: number, previous: number, t: TripText) {
  const refusal = moveBackRefusal(shape, index);
  const stop = shape.stops[index];
  if (refusal === "notOffered" || !stop) return null;
  return {
    label: t("trip.moveBack", { place: stop.name, previous }),
    disabled: refusal === "nightsFull",
  };
}

/** How far into its day a stop lies, for the row itself; the day's first stop has none. */
const drivenToday = (stop: Stop | undefined, dayStart: Stop | undefined, t: TripText) =>
  stop && dayStart ? t("trip.kmFromStart", { km: stop.km - dayStart.km }) : null;

/** A day's distance and driving time, and the breaks it takes when it takes any. */
const dayDriveText = (km: number, seconds: number, breaks: number, t: TripText) =>
  breaks > 0
    ? t("trip.dayDriveBreaks", {
        km,
        duration: durationText(seconds, t),
        breaks: durationText(breaks, t),
      })
    : t("trip.dayDrive", { km, duration: durationText(seconds, t) });

/**
 * The stops split into the days of driving `timeline` gives them, each with its heading, from →
 * to, distance and driving time, the times it leaves and arrives (with `times`), the night that
 * ends it, the hours input that sets its driving (`drive` the address's hours) and its `rows`
 * (`stopRows`' for the same stops). A trip of one day has a slim header, its driving and hours
 * alone, and its rows dated as one list. A day after the first opens with the previous night's
 * stop again, at the time it leaves, with the weather it is left in.
 * `nights` are the stops chosen to end a day at (indexes), and `freeNights` how many more may
 * be: a town, stop on the way or night's own stop gets a button to choose or drop it, and a
 * day ending at one says how to drop it, and warns when it drives longer than its hours. Each day
 * after the first offers to join the day before (`joinOf`), and its towns to move into it
 * with the stops before them (`moveBackRefusal`).
 */
export function tripDays(
  {
    stops,
    timeline,
    times,
    rows,
    drive,
    nights,
    freeNights,
    timeZone,
    leaveAt = [],
  }: {
    stops: Stop[];
    timeline: TimelineStop[];
    times: StopTimes | null;
    rows: StopRow[];
    drive: number[];
    nights: number[];
    freeNights: number;
    timeZone?: string;
    leaveAt?: readonly (string | null)[];
  },
  t: TripText,
) {
  const bounds = dayBounds(timeline);
  const choice = (stop: Stop | undefined, index: number) =>
    stop ? nightChoice(stop, nights.includes(index), freeNights > 0, t) : null;
  const single = bounds.length === 1;
  const origin = originOf(rows, t, timeZone);
  const shape = { stops, bounds, drive, chosen: nights, freeNights };
  return bounds.map(([first, last], day) => {
    const leaves = times ? (day === 0 ? times.arrivals[0] : times.leaves[first]) : undefined;
    const leavingClock = (row: StopRow) =>
      leaves == null ? null : stopClock(leaves, row.zone, origin);
    const dayRows = rows.slice(first, last + 1).map((row, index) =>
      index === 0 && day > 0
        ? {
            ...row,
            time: leavingClock(row)?.time ?? null,
            otherZone: otherZoneText(leavingClock(row), origin, t),
            dayKm: null,
            ...row.leaving,
            highlight: row.leavingHighlight,
            night: null,
            moveBack: null,
          }
        : {
            ...row,
            dayKm: index === 0 ? null : drivenToday(stops[first + index], stops[first], t),
            night: choice(stops[first + index], first + index),
            moveBack: moveBackButton(shape, first + index, day, t),
          },
    );
    const arrivals = times ? times.arrivals.slice(first, last + 1) : null;
    const dayZones = rows.slice(first, last + 1).map((row) => row.zone ?? origin.zone);
    // The night's stop the day leaves from, by whose clock it leaves.
    const leavingZone = dayZones[0];
    const headings = arrivals
      ? rowHeadings(
          leaves == null ? arrivals : [leaves, ...arrivals.slice(1)],
          single ? null : (leaves ?? null),
          dayZones,
        )
      : [];
    const start = stops[first];
    const end = stops[last];
    const named = !single && start !== undefined && end !== undefined;
    const endsAtNight = last < stops.length - 1 && end !== undefined;
    const seconds = spanSeconds(stops, first, last);
    const chosenEnd = endsAtNight && nights.includes(last);
    const departure = times ? instantTime(times.arrivals[0] ?? 0, timeZone) : null;
    const leave =
      single || leaves == null || departure === null
        ? null
        : dayLeaveField(day + 1, departure, leaveAt, t);
    // By the clock where the day ends, with the start's where that differs, as its last row.
    const arrivalClock =
      leaves == null || !times
        ? null
        : stopClock(times.arrivals[last] ?? leaves, rows[last]?.zone ?? null, origin);
    const zonedTime = (clock: ReturnType<typeof stopClock> | null) =>
      clock &&
      (clock.unsure && origin.known
        ? t("trip.timeAtOrigin", { time: clock.time, place: origin.name })
        : clock.atOrigin === null
          ? clock.time
          : t("trip.arrivesOtherZone", {
              time: clock.time,
              atOrigin: clock.atOrigin,
              place: origin.name,
            }));
    const arrives = zonedTime(arrivalClock);
    const nightZone = rows[last]?.zone ?? origin.zone;
    // Leaving the shortest rest after the night's arrival: the rest set when, not the day's time.
    const rested =
      day > 0 &&
      leaves != null &&
      leaves - (times?.arrivals[first] ?? 0) === MIN_REST_HOURS * HOUR_SECONDS * 1000;

    const header = {
      slim: single,
      title: single
        ? null
        : leaves == null
          ? t("trip.drivingDay", { day: day + 1 })
          : t("trip.dayHeading", { day: day + 1, date: instantDay(leaves, leavingZone) }),
      // By the title's clock, so a file named after the day matches its title.
      date: leaves == null ? null : instantDate(leaves, leavingZone),
      route: named ? t("trip.dayRoute", { from: stopName(start, t), to: stopName(end, t) }) : null,
      drive: dayDriveText(
        (end?.km ?? 0) - (start?.km ?? 0),
        seconds,
        // Breaks only move the clock, so a trip without one shows none.
        times ? (timeline[last]?.breaks ?? 0) : 0,
        t,
      ),
      // The input shows when the day leaves, unless it leaves later than that (after a late
      // arrival or a ferry), which the text then says.
      times:
        single || leaves == null || arrives === null
          ? null
          : leave?.value === instantTime(leaves, timeZone)
            ? t("trip.dayArrives", { arrives })
            : t("trip.dayTimes", {
                leaves: zonedTime(stopClock(leaves, rows[first]?.zone ?? null, origin)) ?? "",
                arrives,
                rest: rested ? MIN_REST_HOURS : 0,
              }),
      leave,
      hours: dayHoursField(drive, day + 1, bounds.length, t),
      joinBack: joinBackButton(shape, day + 1, t),
      longDay:
        chosenEnd && seconds > dayReach(drive, day) * HOUR_SECONDS
          ? t("trip.longDay", { duration: durationText(seconds, t) })
          : null,
      // Counted after the opening row takes its morning's highlight, so a night's stop counts on
      // the evening it arrives and the morning it leaves, each on its own day.
      highlights: highlightCount(dayRows, t),
    };
    return {
      key: `day-${day + 1}`,
      label: single ? t("trip.stops") : t("trip.dayStops", { day: day + 1 }),
      header,
      rows: dayRows.map(
        (row, index): DayRow => ({
          ...row,
          heading: headings[index] ?? null,
          highlighted: row.highlight !== null,
        }),
      ),
      night: endsAtNight
        ? nightLine(
            stopName(end, t),
            times?.arrivals[last],
            times?.leaves[last],
            { timed: times !== null, chosen: chosenEnd },
            t,
            (instant) => ({
              day: instantWeekday(instant, nightZone),
              time: zonedTime(stopClock(instant, rows[last]?.zone ?? null, origin)) ?? "",
            }),
          )
        : null,
      sleep:
        endsAtNight && end
          ? sleepAt(
              end,
              times?.arrivals[last],
              times?.leaves[last],
              { timed: times !== null, chosen: chosenEnd },
              t,
              nightZone,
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
