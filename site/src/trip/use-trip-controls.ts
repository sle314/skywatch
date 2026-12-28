import { startTransition, useRef } from "react";
import { placesQuery } from "@/trip/address/trip-storage";
import { useDayMoves } from "@/trip/days/use-day-moves";
import { useDaySpread } from "@/trip/days/use-day-spread";
import { departureChanges } from "@/trip/departure/departure-changes";
import { useDepartureField } from "@/trip/departure/use-departure-field";
import { useTripNights } from "@/trip/nights/use-trip-nights";
import { useSettingsFold } from "@/trip/settings/use-settings-fold";
import type { TripDays } from "@/trip/stops/use-trip-days";
import { useFocusHandoff } from "@/trip/use-focus-handoff";
import type { TripCore, WorkspaceText } from "@/trip/use-trip-core";

/** What changes the trip, shared by the sections: the settings' fold, the departure field, the
 * nights, the hours and leaving times, moving stops into the day before, spreading the hours
 * over a number of days, and where focus goes when a part leaves the page. */
export function useTripControls(core: TripCore, { days }: TripDays, t: WorkspaceText) {
  const { settings, address, go, now, draft, addressPlaces, changed, depart } = core;
  const routesRef = useRef<HTMLElement>(null);
  const ready = Boolean(draft.from && draft.to);
  const routesFound = core.found.length > 0;
  const fold = useSettingsFold({
    found: routesFound,
    places: placesQuery(addressPlaces),
    changed,
  });
  const departField = useDepartureField(depart, settings.depart, now, fold.open);
  // What every change is written onto, so none puts back a value still on its way.
  const current = {
    ...settings,
    spacing: core.spacing,
    timed: core.shownTimed,
    drive: core.shownDrive,
    nights: core.nights,
    leaveAt: core.leaveAt,
    depart: departField.toKeep,
  };
  const tripNights = useTripNights({
    current,
    go,
    showNights: address.show.nights,
    placed: core.placed,
    route: core.route,
    viaPlaces: core.viaPlaces,
    changed,
    routesFailed: core.routes.status === "failed",
    routesRef,
  });
  const dayMoves = useDayMoves({
    current,
    show: address.show,
    go,
    placed: core.placed,
    viaPlaces: core.viaPlaces,
    focusChosen: tripNights.focusChosen,
  });
  const daySpread = useDaySpread({
    memo: core.spreadMemo,
    current,
    show: address.show,
    go,
    placed: core.placed,
    addressPlaces,
    draft,
  });
  const changeDrive = (drive: number[]) => {
    daySpread.clear();
    startTransition(() => {
      address.show.drive(drive);
      go({ ...current, drive });
    });
  };
  const departureChange = departureChanges(
    {
      departField,
      address,
      current,
      timed: core.timed,
      depart,
      leaveAt: core.leaveAt,
      dayCount: days.length,
    },
    t,
  );
  // The summary and the tools beside the routes go when the routes do (searching again), the
  // form opening in the summary's place: focus goes to the routes, or the Start field.
  const routesGoneRef = useFocusHandoff(() => routesRef.current ?? fold.start());
  // The clash notice goes once a choice is made, from one of its buttons: focus goes to the
  // Start field, or to Edit while the settings are folded (the field is hidden then).
  const clashGoneRef = useFocusHandoff(() => (fold.open ? fold.start() : fold.toggleRef.current));
  return {
    routesRef,
    ready,
    routesFound,
    fold,
    departField,
    current,
    tripNights,
    dayMoves,
    daySpread,
    changeDrive,
    ...departureChange,
    routesGoneRef,
    clashGoneRef,
  };
}

export type TripControls = ReturnType<typeof useTripControls>;
