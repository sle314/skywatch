import { type ChangeEvent, useMemo, useState } from "react";
import { type PickerOpener, pickerOpener } from "@/shared/open-picker";
import { departureInWindow, departureWindow, type TripSettings } from "@/trip/address/trip-url";
import {
  type DepartureField,
  departureHint,
  departureOnAddress,
  departureOnLeave,
  departureReasonDropped,
  departureToKeep,
  departureTyped,
  UNTOUCHED,
} from "@/trip/departure/departure-field.helpers";
import type { TripText } from "@/trip/trip-text";

/** The departure field: what it shows, the times it takes, why what was left in it was put back
 * (null once a time is taken), and its handlers. */
export interface DepartureFieldView {
  value: string;
  min: string;
  max: string;
  hint: string | null;
  change: (event: ChangeEvent<HTMLInputElement>) => void;
  leave: () => void;
  picker: PickerOpener;
}

/** The departure field's state: what is typed until the address has it, and the times it takes. */
export function useDepartureField(
  depart: string,
  addressDepart: string | null,
  now: Date,
  foldOpen: boolean,
) {
  // Built from the hourly clock, so it moves on with the default departure.
  const departWindow = useMemo(() => departureWindow(now), [now]);

  // The departure field shows the address's, or what is typed until the address has it.
  const [field, setField] = useState<DepartureField>(UNTOUCHED);
  const [followedDepart, setFollowedDepart] = useState(depart);
  if (followedDepart !== depart) {
    setFollowedDepart(depart);
    setField(departureOnAddress(field, depart));
  }
  // A departure put back says why until the settings fold or open again (a search, Edit), as the
  // departure itself may not change and so wouldn't clear it.
  const [followedOpen, setFollowedOpen] = useState(foldOpen);
  if (followedOpen !== foldOpen) {
    setFollowedOpen(foldOpen);
    setField(departureReasonDropped);
  }

  return {
    window: departWindow,
    toKeep: departureToKeep(field, addressDepart, departWindow),
    reset: () => setField(UNTOUCHED),
    // Written as the field writes a time, so a change made before the address has it (a later
    // day's time) keeps this departure rather than the address's.
    typed: (next: string) => setField(departureTyped(UNTOUCHED, next, departWindow)),
    fieldView: (
      go: (next: TripSettings) => void,
      current: TripSettings,
      t: TripText,
    ): DepartureFieldView => ({
      value: field.draft ?? depart,
      min: departWindow.min,
      max: departWindow.max,
      hint: departureHint(field, departWindow, t),
      change: (event) => {
        const typed = event.target.value;
        setField((shown) => departureTyped(shown, typed, departWindow));
        if (departureInWindow(typed, departWindow)) go({ ...current, depart: typed });
      },
      leave: () => setField((shown) => departureOnLeave(shown, departWindow)),
      picker: pickerOpener,
    }),
  };
}
