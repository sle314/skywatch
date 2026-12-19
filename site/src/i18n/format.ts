import { locale } from ".";

// Forecast days are calendar days in the place's own time zone ("2026-12-19"), so they are
// read and shown as UTC to keep every viewer on the same day.
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });

const weekdayLong = formatter({ weekday: "long" });
const weekdayShort = formatter({ weekday: "short" });
const monthDay = formatter({ month: "short", day: "numeric" });
const mediumDate = formatter({ dateStyle: "medium" });
const longDate = formatter({ dateStyle: "long" });

/** "Saturday" */
export const weekday = (day: string) => weekdayLong.format(asDate(day));
/** "Sat" */
export const shortWeekday = (day: string) => weekdayShort.format(asDate(day));
/** "Dec 19" */
export const shortDate = (day: string) => monthDay.format(asDate(day));
/** "Dec 19, 2026" */
export const mediumDay = (day: string) => mediumDate.format(asDate(day));
/** "December 19, 2026" */
export const longDay = (day: string) => longDate.format(asDate(day));

/** "06:00" */
export const hourOfDay = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** The calendar day a moment falls on where the browser is, e.g. "2026-12-19". */
export function localDay(moment: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${moment.getFullYear()}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`;
}

/** `count` consecutive calendar days starting with the one `moment` falls on locally. */
export function daysFrom(moment: Date, count: number): string[] {
  return Array.from({ length: count }, (_, offset) => {
    const day = new Date(moment);
    day.setDate(day.getDate() + offset);
    return localDay(day);
  });
}
