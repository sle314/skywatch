import { DRIVE_HOURS, driveHoursOf } from "@/trip/address/trip-url";

/** One day in the editor: its typed text, and a key that stays with it as days before it are
 * dropped or removed, so a row's controls keep acting on that day. */
export interface DriveDay {
  key: number;
  text: string;
}

/** The days the hours stand for, keyed from `firstKey` on. */
export const driveDaysOf = (drive: number[], firstKey = 0): DriveDay[] =>
  drive.map((hours, index) => ({ key: firstKey + index, text: String(hours) }));

const nextKey = (days: DriveDay[]) => Math.max(-1, ...days.map((day) => day.key)) + 1;

/** The hours one day's text stands for, a decimal comma read as a point ("8,5"). */
const typedHours = (text: string) => driveHoursOf(text.replace(",", "."));

const isBlank = (text: string) => text.trim() === "";

/** The days once committed and the hours they write: blank days left out, the rest showing the
 * hours written ("8,5" as "8.5"), keys kept; or null while a day holds text that isn't a day's
 * driving, so nothing is written. */
export function committedDays(days: DriveDay[]): { days: DriveDay[]; drive: number[] } | null {
  const kept: DriveDay[] = [];
  const drive: number[] = [];
  for (const day of days) {
    if (isBlank(day.text)) continue;
    const hours = typedHours(day.text);
    if (hours === null) return null;
    kept.push({ key: day.key, text: String(hours) });
    drive.push(hours);
  }
  return { days: kept, drive };
}

/** Whether a day's text needs an error: typed, but not a day's driving. Blank is left alone,
 * as committing drops it. */
export const wrongHours = (text: string) => !isBlank(text) && typedHours(text) === null;

export const sameDrive = (a: number[] | null | undefined, b: number[]) =>
  a != null && a.length === b.length && a.every((hours, index) => hours === b[index]);

/** The days once the address's hours change to `drive`: kept when they already say it, or when
 * `drive` is what the editor itself `written` after a pause (typing on since then must
 * survive that write arriving), else the address's under new keys. */
export const daysOnAddress = (
  days: DriveDay[],
  drive: number[],
  written: number[] | null = null,
) =>
  sameDrive(committedDays(days)?.drive, drive) || sameDrive(written, drive)
    ? days
    : driveDaysOf(drive, nextKey(days));

/** How long typing pauses before the typed hours are written. */
export const DRIVE_COMMIT_MS = 600;

/** The hours to write after a pause in typing, or null: nothing new, or a day blank or not a
 * day's driving (blank is dropped only on leaving the editor). */
export function pausedDrive(days: DriveDay[], drive: number[]): number[] | null {
  if (days.some((day) => isBlank(day.text))) return null;
  const saved = committedDays(days);
  return saved && !sameDrive(saved.drive, drive) ? saved.drive : null;
}

/** Whether every day the editor takes is listed, so no more can be added. */
export const allDays = (days: unknown[]) => days.length >= DRIVE_HOURS.days;

/** The days with another added, driving as long as the last, or a working day's 8 h when there
 * is none or it isn't a day's driving. */
export function withDayAdded(days: DriveDay[]): DriveDay[] {
  if (allDays(days)) return days;
  const last = days.at(-1);
  const hours = last === undefined ? null : typedHours(last.text);
  return [...days, { key: nextKey(days), text: String(hours ?? DRIVE_HOURS.default) }];
}

/** How many days the trip takes past those listed, driving the last day's hours; 0 for none. */
export const daysPastListed = (drive: number[], daysNeeded: number) =>
  drive.length > 0 ? Math.max(0, daysNeeded - drive.length) : 0;

/** The hours with day `day` (from 1) driving `hours` and every other day as before: days before
 * it without an entry of their own get the repeating last value, and days after it that the last
 * value covered keep it, those the change adds to the trip too. Null past the days the address
 * keeps; there day 14's entry, the last, sets every later day. */
export function dayHoursChange(drive: number[], day: number, hours: number): number[] | null {
  if (day < 1 || day > DRIVE_HOURS.days) return null;
  const last = drive.at(-1);
  if (last === undefined) return [hours];
  const before = Array.from({ length: day - 1 }, (_, index) => drive[index] ?? last);
  const after = drive.length > day ? drive.slice(day) : day < DRIVE_HOURS.days ? [last] : [];
  return [...before, hours, ...after];
}

/** The address's hours and the trip's days when a day's hours input took focus: every write
 * until it is left is worked out from them, so a pause in typing doesn't change what is written. */
export interface DayHoursBase {
  drive: number[];
  days: number;
}

/** Whether a day's input sets every day's hours: on a trip of one day, or one driven without
 * stops, which has no last value to repeat. */
export const uniformHours = (base: DayHoursBase) => base.days === 1 || base.drive.length === 0;

/** The hours day `day`'s input writes for `text`, or null for none: not a day's driving, or
 * blank on a day of its own, as dropping its entry would shift every later day's hours. Set
 * for every day, blank drives without stops. */
export function dayHoursWrite(base: DayHoursBase, day: number, text: string): number[] | null {
  const uniform = uniformHours(base);
  if (isBlank(text)) return uniform ? [] : null;
  const hours = typedHours(text);
  if (hours === null) return null;
  return uniform ? [hours] : dayHoursChange(base.drive, day, hours);
}

/** What a day's hours input writes after a pause in typing: `dayHoursWrite`'s, but never for
 * blank (written only on leaving or Enter) nor what the address already holds. */
export function pausedDayHours(
  base: DayHoursBase | null,
  day: number,
  typed: string | null,
  drive: number[],
): number[] | null {
  if (base === null || typed === null || isBlank(typed)) return null;
  const next = dayHoursWrite(base, day, typed);
  return next && !sameDrive(next, drive) ? next : null;
}
