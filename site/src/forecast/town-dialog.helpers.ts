import type { HourMark } from "@/forecast/city-view.helpers";
import { DEFAULT_DAYS } from "@/forecast/forecast-workspace.helpers";
import type { Translate } from "@/i18n";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { City, DayForecast, PlaceForecast } from "@/weather/types";

/** An instant a trip is at a place: when it gets there, or leaves it. */
export type TownMark = { kind: "arrive" | "leave"; at: number };

/** What a click hands the town dialog. */
export type TownOpening = {
  place: City;
  /** Km from the trip's start; null when not opened from a trip. */
  km: number | null;
  /** A point on the route with no town near ("Km 255"). */
  kmMark: boolean;
  /** Whether the trip has a departure; null when not opened from a trip. */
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

export type TownDialogText = Translate<"town.hoursIn">;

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

/** The dialog's title and the lines under it. `viewerOffsetSeconds` is the viewer's own offset
 * now: the town's clock is noted only when it differs. */
export function townDialogView(
  town: TownOpening,
  forecast: PlaceForecast | null,
  viewerOffsetSeconds: number,
  t: TownDialogText,
) {
  const offset = forecast?.utcOffsetSeconds ?? null;
  return {
    title: town.place.name,
    country: town.place.country,
    hoursNote:
      offset !== null && offset !== viewerOffsetSeconds
        ? t("town.hoursIn", { offset: offsetLabel(offset) })
        : null,
  };
}
