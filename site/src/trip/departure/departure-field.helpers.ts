import { clockTime, instantDay } from "@/i18n/format";
import {
  type DepartureWindow,
  departureInstant,
  departureInWindow,
  isClockTime,
} from "@/trip/address/trip-url";
import type { TripText } from "@/trip/trip-text";

/** Why the field last put back what was left in it: a time outside the forecast, or no whole
 * real date (a cleared part, 31 February). */
export type DepartureRefusal = "outside" | "incomplete";

/** The departure field's own state: what is typed (null while it shows the address's), the
 * times written to the address from it since, in order, and why it last put a time back, until
 * one is taken. */
export interface DepartureField {
  draft: string | null;
  written: string[];
  refused: DepartureRefusal | null;
}

export const UNTOUCHED: DepartureField = { draft: null, written: [], refused: null };

/** The field after typing `typed`, which goes to the address when it is a time in `window`. */
export function departureTyped(
  field: DepartureField,
  typed: string,
  window: DepartureWindow,
): DepartureField {
  return departureInWindow(typed, window)
    ? { draft: typed, written: [...field.written, typed], refused: null }
    : { ...field, draft: typed };
}

/**
 * The field once the address's departure changes to `address`. The last time written arriving
 * settles it; an earlier one is the field's own write still catching up, so the draft stays;
 * anything else came from outside (a link, going back, the clock), and the field follows it.
 */
export function departureOnAddress(field: DepartureField, address: string): DepartureField {
  if (field.written.at(-1) === address) {
    // A half-typed time stays while the user is still at it.
    return { ...field, draft: field.draft === address ? null : field.draft, written: [] };
  }
  return field.written.includes(address) ? field : UNTOUCHED;
}

/** The field once left: a half-typed time, or one outside `window`, gives way to the last one
 * written, still on its way, or to the address's, and the field keeps why. Judged on leaving, not
 * while typing, as the browser passes through other dates on the way to one (year 0002, 0020). */
export function departureOnLeave(field: DepartureField, window: DepartureWindow): DepartureField {
  if (field.draft === null || departureInWindow(field.draft, window)) return field;
  return {
    ...field,
    draft: field.written.at(-1) ?? null,
    refused: departureInstant(field.draft) === null ? "incomplete" : "outside",
  };
}

/** The field once the settings fold or open again: the note on why it put a time back has been
 * read by then, and would otherwise stay under the form long after. */
export function departureReasonDropped(field: DepartureField): DepartureField {
  return field.refused === null ? field : { ...field, refused: null };
}

/** The departure every other change writes to the address, so none puts back the one the field
 * replaces: the typed time, else the address's (null for the default). */
export function departureToKeep(
  field: DepartureField,
  address: string | null,
  window: DepartureWindow,
): string | null {
  return departureInWindow(field.draft, window) ? field.draft : address;
}

/** A window bound as its day and time where the viewer is ("Sat, Dec 19", "00:00"). */
function boundText(bound: string) {
  const instant = departureInstant(bound);
  // Every bound is a wall time the window built, so this is only a guard.
  if (instant === null) return { day: bound.slice(0, 10), time: bound.slice(11) };
  return { day: instantDay(instant), time: clockTime(instant) };
}

/** The window's bounds as the departure hint names them. */
export function departureWindowText(window: DepartureWindow) {
  const first = boundText(window.min);
  const last = boundText(window.max);
  return { firstDay: first.day, firstTime: first.time, lastDay: last.day, lastTime: last.time };
}

/** The note under the departure field saying why it put back what was left in it, if it did. */
export function departureHint(
  field: DepartureField,
  window: DepartureWindow,
  t: TripText,
): string | null {
  if (field.refused === "outside") return t("trip.departureOutside", departureWindowText(window));
  if (field.refused === "incomplete") return t("trip.departureIncomplete");
  return null;
}

/** Day 1's leaving time `time` as a departure, on the date of the one being edited (`editing`,
 * null when none is) or else of the one shown (`shown`); null when that departure is it already,
 * or for a `time` that isn't "HH:MM". */
export function dayOneDeparture(
  time: string,
  editing: string | null,
  shown: string,
): string | null {
  if (!isClockTime(time)) return null;
  const departure = editing ?? shown;
  const next = `${departure.slice(0, 10)}T${time}`;
  return next === departure ? null : next;
}

/** The departure moved to `date` ("YYYY-MM-DD"), keeping the time of day of the one being edited
 * (`editing`, null when none is) or else of the one shown (`shown`); null when that departure is
 * on that date already, or for a `date` that isn't one. */
export function departureOnDate(
  date: string,
  editing: string | null,
  shown: string,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const departure = editing ?? shown;
  const next = `${date}${departure.slice(10)}`;
  return next === departure ? null : next;
}

/** The leaving times with day `day`'s (from 2) set to `time`, null for the departure's: the
 * stored departure's time of day (`depart`, null when none is stored) is kept as null, as the
 * address writes it, so moving the departure moves that day too; trailing nulls are dropped, and
 * so are the times of days past the trip's `days`, which would apply to another stretch once the
 * days are counted again. A `time` that isn't "HH:MM" changes nothing. */
export function leaveAtWith(
  leaveAt: readonly (string | null)[],
  day: number,
  time: string | null,
  depart: string | null,
  days: number,
): (string | null)[] {
  if (time !== null && !isClockTime(time)) return [...leaveAt];
  const next = Array.from(
    { length: Math.max(leaveAt.length, day - 1) },
    (_, index) => leaveAt[index] ?? null,
  );
  next[day - 2] = time === depart?.slice(11) ? null : time;
  return leaveAtWithin(next, days);
}

/** The leaving times of a trip of `days` days (all when not given): none past its last day, and
 * trailing nulls dropped, as the address writes them. */
export function leaveAtWithin(leaveAt: readonly (string | null)[], days = Infinity) {
  const kept = leaveAt.slice(0, Math.max(0, days - 1));
  while (kept.length > 0 && kept.at(-1) === null) kept.pop();
  return kept;
}
