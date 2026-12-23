import type { HourMark } from "@/forecast/city-view.helpers";
import { DEFAULT_DAYS } from "@/forecast/forecast-workspace.helpers";
import type { Translate } from "@/i18n";
import { clockTime, instantDay } from "@/i18n/format";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { City, DayForecast, PlaceForecast } from "@/weather/types";

/** An instant a trip is at a place: when it gets there, or leaves it. */
export type TownMark = { kind: "arrive" | "leave"; at: number };

/** What a click hands the town dialog. */
export type TownOpening = {
  place: City;
  /** Km from the trip's start; null when not opened from a trip, or at its start. */
  km: number | null;
  /** A point on the route with no town near ("Km 255"). */
  kmMark: boolean;
  /** Whether the trip has a departure; null when not opened from a trip, or at its start, which
   * is never arrived at. */
  timed: boolean | null;
  marks: TownMark[];
  /** A day to open on, else the days. */
  date: string | null;
  /** A day the days shown reach, such as the one being compared. */
  reach: string | null;
  /** Gets focus back when the dialog closes. */
  opener: HTMLElement | null;
};

/** An opening as the dialog holds it, `key` new on every opening. */
export type HeldOpening = TownOpening & { key: number };

/** A history entry's state for an open town dialog; new each time, as the router writes its own
 * state into what it is handed. */
export function dialogEntry() {
  return { townDialog: true };
}

/** Whether a history entry's state is one an open town dialog added. */
export function isDialogEntry(state: unknown): boolean {
  return typeof state === "object" && state !== null && "townDialog" in state;
}

export type TownDialogText = Translate<
  | "town.hoursIn"
  | "town.km"
  | "town.kmMark"
  | "town.noDeparture"
  | "town.arrive"
  | "town.leave"
  | "town.arriveOn"
  | "town.leaveOn"
  | "town.withLocal"
  | "town.localTime"
  | "town.pastForecast"
  | "town.beforeForecast"
>;

const NO_FORECAST: PlaceForecast = { utcOffsetSeconds: null, timeZone: null, days: [] };
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Where a trip's instant lands in the forecast: on an hour of one of its days, before its
 * first day or after its last hour, or nowhere when its offset is not known or its hour is
 * missing. */
export type MarkPlace =
  | { status: "placed"; mark: HourMark; line: string }
  | { status: "before" | "past" | "unplaced"; mark: null; line: string };

/**
 * The trip's instants as the forecast's own hours. Its hours are labelled with one fixed offset
 * (`utcOffsetSeconds`), so an instant moved by it and read as UTC is the row's label, even past
 * a daylight saving change the rows don't follow; rounded to the nearest of them (15:35 in a
 * +05:30 town is 16:00, which rounding the instant first would put at 15:00), though never past
 * its day's 23:00. Labels are the viewer's clock, as the stops are, with the town's real clock
 * (its zone, which does follow the change) beside it when that reads differently; a card's
 * tag, short, keeps one clock: the viewer's, or the town's when that reads differently.
 */
export function hourMarks(
  marks: TownMark[],
  { utcOffsetSeconds, timeZone, days }: PlaceForecast,
  t: TownDialogText,
  viewerZone: string | undefined,
): MarkPlace[] {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  return marks.map(({ kind, at }) => {
    const viewer = clockTime(at, viewerZone);
    const day = instantDay(at, viewerZone);
    if (utcOffsetSeconds === null || first === undefined || last === undefined) {
      return { status: "unplaced", mark: null, line: t(`town.${kind}On`, { day, time: viewer }) };
    }
    const shifted = at + utcOffsetSeconds * 1000;
    const local = timeZone === null ? clockTime(shifted, "UTC") : clockTime(at, timeZone);
    const time = local === viewer ? viewer : t("town.withLocal", { time: viewer, local });
    // Rounding stops at the day's last row, so 23:40 stays on its own day's card (and on the
    // forecast's last day, rather than past it).
    const lastRow = Math.floor(shifted / DAY_MS) * DAY_MS + 23 * HOUR_MS;
    const hour = new Date(Math.min(Math.round(shifted / HOUR_MS) * HOUR_MS, lastRow));
    const date = hour.toISOString().slice(0, 10);
    const when = t(`town.${kind}On`, { day, time });
    if (date < first)
      return { status: "before", mark: null, line: t("town.beforeForecast", { when }) };
    const past = { status: "past", mark: null, line: t("town.pastForecast", { when }) } as const;
    if (date > last) return past;
    // A day can lack hours, the forecast's far end most of all: a mark there has no row to sit on.
    const rows = days.find((entry) => entry.date === date)?.hours ?? [];
    const row = hour.getUTCHours();
    if (!rows.some((entry) => entry.hour === row)) {
      const beyond = date === last && row > (rows.at(-1)?.hour ?? -1);
      return beyond ? past : { status: "unplaced", mark: null, line: when };
    }
    const mark = {
      date,
      hour: row,
      label: t(`town.${kind}`, { time }),
      // The card is the town's day: in the viewer's clock alone, a 00:30 arrival there could
      // read "Arrive 22:30" on that next day's card.
      tag: t(`town.${kind}`, {
        time: local === viewer ? viewer : t("town.localTime", { time: local }),
      }),
    };
    return { status: "placed", mark, line: when };
  });
}

/** A zone's offset from UTC at an instant, in seconds: "GMT+05:30" read back. */
export function zoneOffsetSeconds(at: number, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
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

/** How many days the dialog shows: Single city's default, stretched to reach the last marked
 * or asked day, at most the forecast's. Asking the opening day as well as the open one keeps
 * a far day's card there when Back closes it. */
export function townDays(days: DayForecast[], marks: HourMark[], dates: (string | null)[]): number {
  const wanted = [...marks.map((mark) => mark.date), ...dates.filter((date) => date !== null)];
  const reach = Math.max(0, ...wanted.map((day) => days.findIndex((entry) => entry.date === day)));
  return Math.min(MAX_FORECAST_DAYS, Math.max(DEFAULT_DAYS, reach + 1));
}

/** The dialog's title, the lines under it and the hours it marks. `viewer.offsetSeconds` is the
 * viewer's own offset now: the town's clock is noted only when it differs, or when the town's
 * clock has moved from the rows' by a marked time (a daylight saving change), as a mark then sits
 * on a row reading otherwise. */
export function townDialogView(
  town: TownOpening,
  forecast: PlaceForecast | null,
  viewer: { offsetSeconds: number; zone?: string },
  t: TownDialogText,
) {
  const offset = forecast?.utcOffsetSeconds ?? null;
  const zone = forecast?.timeZone ?? null;
  const moved =
    zone !== null && town.marks.some(({ at }) => zoneOffsetSeconds(at, zone) !== offset);
  const places = hourMarks(town.marks, forecast ?? NO_FORECAST, t, viewer.zone);
  const where =
    town.km === null
      ? []
      : [town.kmMark ? t("town.kmMark", { km: town.km }) : t("town.km", { km: town.km })];
  return {
    title: town.place.name,
    country: town.place.country,
    lines: [
      ...where,
      ...(town.timed === false ? [t("town.noDeparture")] : []),
      ...places.map((place) => place.line),
    ],
    marks: places.flatMap((place) => (place.mark ? [place.mark] : [])),
    hoursNote:
      offset !== null && (offset !== viewer.offsetSeconds || moved)
        ? t("town.hoursIn", { offset: offsetLabel(offset) })
        : null,
  };
}
