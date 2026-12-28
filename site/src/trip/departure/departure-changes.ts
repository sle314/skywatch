import { startTransition } from "react";
import type { Translate } from "@/i18n";
import { departureInWindow, type TripSettings, wallTime } from "@/trip/address/trip-url";
import type { useTripAddress } from "@/trip/address/use-trip-address";
import {
  dayOneDeparture,
  departureOnDate,
  departureWindowText,
  leaveAtWith,
} from "@/trip/departure/departure-field.helpers";
import type { useDepartureField } from "@/trip/departure/use-departure-field";

interface DepartureTrip {
  departField: ReturnType<typeof useDepartureField>;
  address: ReturnType<typeof useTripAddress>;
  /** What every change is written onto, so none puts back a value still on its way. */
  current: TripSettings;
  /** Whether the address's trip is timed; `current` already has the box as last clicked. */
  timed: boolean;
  /** The departure shown: the address's, or the next full hour. */
  depart: string;
  leaveAt: TripSettings["leaveAt"];
  dayCount: number;
}

/** The changes to when the trip leaves: from the advice, the timed box, the date above the days
 * and each day's leaving time. */
export function departureChanges(
  { departField, address, current, timed, depart, leaveAt, dayCount }: DepartureTrip,
  t: Translate<"trip.departureOutside">,
) {
  const { go } = address;
  // Taken as the departure field would take it: kept as typed until the address has it.
  const moveDeparture = (next: string | null): string | null => {
    if (next === null) return null;
    if (!departureInWindow(next, departField.window)) {
      return t("trip.departureOutside", departureWindowText(departField.window));
    }
    departField.typed(next);
    go({ ...current, depart: next });
    return null;
  };
  return {
    // Leaving at a time the advice offers sets the departure, ticking it on if it was off.
    leave: (at: number) => {
      departField.reset();
      startTransition(() => {
        address.show.timed(true);
        go({ ...current, timed: true, depart: wallTime(new Date(at)) });
      });
    },
    changeTimed: (checked: boolean) => {
      // Ticking again starts from the next hour, not a time typed before unticking.
      departField.reset();
      // The router's own transition joins this one, so the click shows until the address lands.
      startTransition(() => {
        address.show.timed(checked);
        go({ ...current, timed: checked, depart: null });
      });
    },
    // Day 1's time moves the departure within its date.
    changeLeave: (day: number, time: string | null): string | null => {
      if (day === 1)
        return time === null ? null : moveDeparture(dayOneDeparture(time, current.depart, depart));
      const stored = current.timed ? current.depart : null;
      const next = leaveAtWith(leaveAt, day, time, stored, dayCount);
      if (JSON.stringify(next) === JSON.stringify(leaveAt)) return null;
      startTransition(() => {
        address.show.leaveAt(next);
        go({ ...current, leaveAt: next });
      });
      return null;
    },
    // The date above the days moves the departure to another day at the same time.
    departDate: timed
      ? {
          value: depart.slice(0, 10),
          min: departField.window.min.slice(0, 10),
          max: departField.window.max.slice(0, 10),
          change: (date: string) => moveDeparture(departureOnDate(date, current.depart, depart)),
        }
      : null,
  };
}
