import { useMemo } from "react";
import { useStore } from "@/shared/use-store";
import { nightsFree } from "@/trip/nights/trip-nights.helpers";
import { rowFieldOptions } from "@/trip/stops/row-fields";
import { rowFieldsStore } from "@/trip/stops/row-fields-store";
import { stopDaysView } from "@/trip/stops/stop-list.helpers";
import { stopName } from "@/trip/stops/stop-rows.helpers";
import type { TripCore, WorkspaceText } from "@/trip/use-trip-core";

/** The trip's stops as rows and days of driving, with the row fields chosen and the nights' names. */
export function useTripDays(core: TripCore, t: WorkspaceText) {
  const { stops, timeline, times, weather, shownDrive, placed, nights, leaveAt, ticked } = core;
  const { timed, timeZone } = core;
  const towns = core.towns.status === "done" ? core.towns.value.source : null;
  const freeNights = nightsFree(nights);
  // Which parts of a stop's row its line shows, kept in the browser and, signed in, the account.
  const rowChoice = useStore(rowFieldsStore);
  const rowFields = useMemo(
    () => ({
      options: rowFieldOptions(rowChoice, timed, t),
      untimed: !timed,
      toggle: rowFieldsStore.toggle,
    }),
    [rowChoice, timed, t],
  );
  const { rows, days } = useMemo(
    () =>
      stopDaysView(
        {
          stops,
          timeline,
          times,
          weather,
          drive: shownDrive,
          nightStops: placed?.nights ?? [],
          freeNights,
          leaveAt,
          ticked,
          rowChoice,
          timeZone,
          towns,
        },
        t,
      ),
    [
      stops,
      timeline,
      times,
      weather,
      shownDrive,
      placed,
      freeNights,
      leaveAt,
      ticked,
      rowChoice,
      timeZone,
      towns,
      t,
    ],
  );
  const nightNames = useMemo(
    () =>
      placed
        ? placed.nights.flatMap((index) => {
            const stop = placed.stops[index];
            return stop ? [stopName(stop, t)] : [];
          })
        : [],
    [placed, t],
  );
  return { canAddNight: freeNights > 0, rowFields, rows, days, nightNames };
}

export type TripDays = ReturnType<typeof useTripDays>;
