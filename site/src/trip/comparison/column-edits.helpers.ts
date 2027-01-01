import type { Translate } from "@/i18n";
import { departureInWindow, departureWindow, type TripSettings } from "@/trip/address/trip-url";
import type { PlannedStops } from "@/trip/days/day-ends";
import type { DayLeaveChange } from "@/trip/days/use-day-leave";
import {
  dayOneDeparture,
  departureWindowText,
  leaveAtWith,
} from "@/trip/departure/departure-field.helpers";
import { toggledNights } from "@/trip/nights/trip-nights.helpers";
import type { ViaOnRoute } from "@/trip/stops/stops";

/** What a column's days can change, as the Days tab's own controls do. */
export interface ColumnEdits {
  hours: { drive: number[]; change: (drive: number[]) => void };
  changeLeave: DayLeaveChange;
  toggleNight: (index: number) => void;
}

/** A compared trip's hours, leaving times and nights, each written as a whole new trip, searching
 * nothing. */
export function columnEdits(
  trip: {
    settings: TripSettings;
    /** The departure shown: the trip's own, or the next full hour. */
    depart: string;
    placed: PlannedStops | null;
    viaPlaces: ViaOnRoute[];
    dayCount: number;
  },
  now: Date,
  write: (next: TripSettings) => void,
  t: Translate<"trip.departureOutside">,
): ColumnEdits {
  const { settings, depart, placed, viaPlaces, dayCount } = trip;
  return {
    hours: { drive: settings.drive, change: (drive) => write({ ...settings, drive }) },
    changeLeave: (day, time) => {
      if (day === 1) {
        const next = time === null ? null : dayOneDeparture(time, null, depart);
        if (next === null) return null;
        const window = departureWindow(now);
        if (!departureInWindow(next, window)) {
          return t("trip.departureOutside", departureWindowText(window));
        }
        write({ ...settings, depart: next });
        return null;
      }
      const stored = settings.timed ? settings.depart : null;
      const next = leaveAtWith(settings.leaveAt, day, time, stored, dayCount);
      if (JSON.stringify(next) !== JSON.stringify(settings.leaveAt)) {
        write({ ...settings, leaveAt: next });
      }
      return null;
    },
    toggleNight: (index) => {
      const nights = placed && toggledNights(settings.nights, placed, viaPlaces, index);
      if (nights) write({ ...settings, nights });
    },
  };
}
