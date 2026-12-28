import { HOUR_SECONDS } from "@/shared/clock";
import { DRIVE_HOURS, type TripNight, type TripSettings } from "@/trip/address/trip-url";
import type { PlannedStops } from "@/trip/days/day-ends";
import { dayBounds, dayTimeline, OVERRUN, spanSeconds } from "@/trip/days/timeline";
import { nightsWithout } from "@/trip/nights/trip-nights.helpers";
import type { Stop } from "@/trip/stops/stops";

/** The hours a day must drive to cover `seconds` of driving, up to the next half hour so it
 * reaches as far, at least half an hour; null past a day's most driving. */
export function grownHours(seconds: number): number | null {
  const steps = Math.ceil(seconds / HOUR_SECONDS / DRIVE_HOURS.step);
  const hours = Math.max(DRIVE_HOURS.min, steps * DRIVE_HOURS.step);
  return hours > DRIVE_HOURS.max ? null : hours;
}

/** The trip's days as the view lists them: each day's first and last stop, the hours, and the
 * stops chosen nights end a day at (indexes). */
export interface DayShape {
  stops: Pick<Stop, "seconds">[];
  bounds: [number, number][];
  drive: number[];
  chosen: number[];
}

/** Joining day `day` (from 2) to the day before: the two days' bounds, how long the joined day
 * drives and the hours that cover it (null past a day's most, or on a trip without hours). */
export interface Join {
  before: [number, number];
  own: [number, number];
  seconds: number;
  hours: number | null;
  /** Whether the joined day ends where it would whatever its hours (a chosen night or the trip's
   * end), so hours set longer than it needs can stay. */
  endFixed: boolean;
  /** Whether the joined day is the trip's last: the later day was, or the joined day's hours reach
   * the end, taking the short last day after it in. */
  endsTrip: boolean;
}

/** Day `day`'s (from 1) join to the day before; null for the first day, one past the trip's, or,
 * on a trip with hours, past day 14, as the address keeps 14 days' hours, the last repeating. */
export function joinOf({ stops, bounds, drive, chosen }: DayShape, day: number): Join | null {
  const before = bounds[day - 2];
  const own = bounds[day - 1];
  if (!before || !own) return null;
  const withHours = drive.length > 0;
  if (withHours && day > DRIVE_HOURS.days) return null;
  const endIndex = stops.length - 1;
  const ownSeconds = spanSeconds(stops, before[0], own[1]);
  const ownHours = withHours ? grownHours(ownSeconds) : null;
  // With no chosen night after it, a day reaching the end within its hours' overrun ends there.
  const endSeconds = spanSeconds(stops, before[0], endIndex);
  const takesLastDay =
    ownHours !== null &&
    own[1] !== endIndex &&
    !chosen.some((index) => index > before[1]) &&
    endSeconds <= ownHours * OVERRUN * HOUR_SECONDS;
  const seconds = takesLastDay ? endSeconds : ownSeconds;
  return {
    before,
    own,
    seconds,
    hours: withHours ? grownHours(seconds) : null,
    endFixed: takesLastDay || own[1] === endIndex || chosen.includes(own[1]),
    endsTrip: takesLastDay || own[1] === endIndex,
  };
}

/** Whether a join drives past a day's most, so it is refused. */
export const joinTooLong = (join: Join, drive: number[]) => drive.length > 0 && join.hours === null;

/** The trip a day move works on: its planned stops and what the address holds. */
export interface DayPlan {
  placed: PlannedStops;
  nights: TripNight[];
  drive: number[];
  leaveAt: (string | null)[];
}

type DayChange = Pick<TripSettings, "drive" | "nights" | "leaveAt">;

const shapeOf = ({ placed, drive }: Pick<DayPlan, "placed" | "drive">): DayShape => ({
  stops: placed.stops,
  bounds: dayBounds(dayTimeline(placed.stops, placed.overnights)),
  drive,
  chosen: placed.nights,
});

/** The leaving times without day `day`'s (from 2), later days' moving down a day, none past the
 * trip's `days` when given, trailing nulls dropped as the address writes them. */
function leaveAtWithout(leaveAt: (string | null)[], day: number, days = Infinity) {
  const next = leaveAt.filter((_, index) => index !== day - 2).slice(0, Math.max(0, days - 1));
  while (next.length > 0 && next.at(-1) === null) next.pop();
  return next;
}

/** The hours with day `day` (from 2) joined to the day before, which drives `hours`: later days
 * keep theirs, and none are kept past the joined day when it is the trip's last. */
function joinedDrive(drive: number[], day: number, hours: number, endsTrip: boolean) {
  const last = drive.at(-1) ?? hours;
  // Filled up to the day after this one, or the joined day's hours would repeat for every later
  // day.
  const next = Array.from(
    { length: Math.max(drive.length, day + 1) },
    (_, index) => drive[index] ?? last,
  );
  next[day - 2] = hours;
  next.splice(day - 1, 1);
  return next.slice(0, endsTrip ? day - 1 : DRIVE_HOURS.days);
}

/**
 * The trip with day `day` (from 2) joined to the day before: the nights ending the day before
 * dropped, this day's leaving time taken out, and the day before's hours set to cover both
 * (`grownHours`; hours set longer stay where the joined day's end is fixed), this day's entry
 * taken out. Without hours only the night goes, as the chosen nights alone split the days.
 * Null when the join isn't offered or is too long.
 */
export function joinedDays(plan: DayPlan, day: number): DayChange | null {
  const join = joinOf(shapeOf(plan), day);
  if (!join || joinTooLong(join, plan.drive)) return null;
  const nights = nightsWithout(plan.nights, plan.placed.ends, join.before[1]);
  const leaveAt = leaveAtWithout(plan.leaveAt, day, join.endsTrip ? day - 1 : undefined);
  if (join.hours === null) return { drive: plan.drive, nights, leaveAt };
  const set = plan.drive[day - 2] ?? plan.drive.at(-1) ?? 0;
  const hours = join.endFixed ? Math.max(set, join.hours) : join.hours;
  return { drive: joinedDrive(plan.drive, day, hours, join.endsTrip), nights, leaveAt };
}
