import { locale } from ".";

// Forecast days are calendar days in the place's own time zone ("2026-12-19"), so they are
// read and shown as UTC to keep every viewer on the same day.
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });

const weekdayLong = formatter({ weekday: "long" });
const weekdayShort = formatter({ weekday: "short" });
const monthDay = formatter({ month: "short", day: "numeric" });
const weekdayMonthDay = formatter({ weekday: "short", month: "short", day: "numeric" });
const mediumDate = formatter({ dateStyle: "medium" });
const longDate = formatter({ dateStyle: "long" });

/** "Saturday" */
export const weekday = (day: string) => weekdayLong.format(asDate(day));
/** "Sat" */
export const shortWeekday = (day: string) => weekdayShort.format(asDate(day));
/** "Dec 19" */
export const shortDate = (day: string) => monthDay.format(asDate(day));
/** "Sat, Dec 19" */
export const weekdayDate = (day: string) => weekdayMonthDay.format(asDate(day));
/** "Dec 19, 2026" */
export const mediumDay = (day: string) => mediumDate.format(asDate(day));
/** "December 19, 2026" */
export const longDay = (day: string) => longDate.format(asDate(day));

/** "06:00" */
export const hourOfDay = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** The calendar day a moment falls on where the browser is, e.g. "2026-12-19". */
export function localDay(moment: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  // Four digits for any year, so a date before 1000 still reads back as one.
  const year = String(moment.getFullYear()).padStart(4, "0");
  return `${year}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`;
}

/** The calendar date `days` days after `date` (`YYYY-MM-DD`). Counted on the date itself in UTC:
 * local midnight plus 24 hours lands on the same date when the clocks go back. */
export function laterDate(date: string, days: number): string {
  const [year = 0, month = 1, dayOfMonth = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, dayOfMonth + days)).toISOString().slice(0, 10);
}

/** `count` consecutive calendar days starting with the one `moment` falls on locally. */
export function daysFrom(moment: Date, count: number): string[] {
  return Array.from({ length: count }, (_, offset) => {
    const day = new Date(moment);
    day.setDate(day.getDate() + offset);
    return localDay(day);
  });
}

// Moments along a trip are instants, shown where the viewer is unless a zone is given (tests).
// One formatter per zone, as a long trip formats thousands of instants each render.
function perZone(options: Intl.DateTimeFormatOptions, locales: string = locale) {
  const made = new Map<string | undefined, Intl.DateTimeFormat>();
  return (timeZone?: string) => {
    let format = made.get(timeZone);
    if (!format) {
      format = new Intl.DateTimeFormat(locales, { ...options, timeZone });
      made.set(timeZone, format);
    }
    return format;
  };
}
const clockFormat = perZone({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayFormat = perZone({ weekday: "short", month: "short", day: "numeric" });
const weekdayFormat = perZone({ weekday: "short" });
const isoDayFormat = perZone({ year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA");
const isoTimeFormat = perZone({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, "en-CA");

const offsetFormat = perZone({ timeZoneName: "longOffset" }, "en-US");

/** "14:30" */
export const clockTime = (instant: number, timeZone?: string) =>
  clockFormat(timeZone).format(instant);
/** "Sun, Dec 20" */
export const instantDay = (instant: number, timeZone?: string) =>
  dayFormat(timeZone).format(instant);
/** "Sun" */
export const instantWeekday = (instant: number, timeZone?: string) =>
  weekdayFormat(timeZone).format(instant);
/** An instant's weekday and clock time, for texts that take both ("Sun" and "14:30"). */
export const weekdayTime = (instant: number, timeZone?: string) => ({
  day: instantWeekday(instant, timeZone),
  time: clockTime(instant, timeZone),
});
/** The time of day an instant falls on as data, "HH:MM" in any locale, e.g. "14:30". */
export const instantTime = (instant: number, timeZone?: string) =>
  isoTimeFormat(timeZone).format(instant);
/** The calendar day an instant falls on, e.g. "2026-12-20". */
export const instantDate = (instant: number, timeZone?: string) =>
  isoDayFormat(timeZone).format(instant);

/** A zone's offset from UTC at an instant, in seconds: "GMT+05:30" read back. */
export function zoneOffsetSeconds(at: number, timeZone: string): number {
  const name = offsetFormat(timeZone)
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value;
  const [, sign = "+", hours = "0", minutes = "0"] = name?.match(/([+-])(\d\d):(\d\d)/) ?? [];
  const seconds = (Number(hours) * 60 + Number(minutes)) * 60;
  return sign === "-" ? -seconds : seconds;
}

/** "UTC", "UTC+05:30", "UTC−05:00": an offset from UTC as a clock reads it. */
export function offsetLabel(seconds: number): string {
  if (seconds === 0) return "UTC";
  const minutes = Math.round(Math.abs(seconds) / 60);
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `UTC${seconds < 0 ? "\u2212" : "+"}${hh}:${mm}`;
}

const regionNames = new Intl.DisplayNames(locale, { type: "region", fallback: "code" });

/** "Croatia" for "HR"; the code itself when the browser doesn't know it. */
export function countryName(code: string): string {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const andList = new Intl.ListFormat(locale, { type: "conjunction" });

/** "Lyon, Bordeaux and Porto" */
export const listText = (items: string[]) => andList.format(items);

/** The text with its first letter upper-cased, for a sentence joined from lower-case words. */
export const sentenceCase = (text: string) =>
  text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
