import { useMemo } from "react";
import { useStore } from "@/shared/use-store";
import type { TripNight } from "@/trip/address/trip-url";
import { nightsFree } from "@/trip/nights/trip-nights.helpers";
import { rowFieldOptions } from "@/trip/stops/row-fields";
import { rowFieldsStore } from "@/trip/stops/row-fields-store";
import { stopDaysView } from "@/trip/stops/stop-list.helpers";
import { stopName } from "@/trip/stops/stop-rows.helpers";
import type { WorkspaceText } from "@/trip/use-trip-core";
import type { TripPlan } from "@/trip/use-trip-plan";

/** What the days are worked out from: a trip's plan and the hours, nights and leaving times shown. */
export type TripDaysInput = Pick<
  TripPlan,
  | "stops"
  | "timeline"
  | "times"
  | "weather"
  | "placed"
  | "towns"
  | "ticked"
  | "timeZone"
  | "forecast"
> & {
  shownDrive: number[];
  nights: TripNight[];
  leaveAt: readonly (string | null)[];
  timed: boolean;
  pictures: boolean;
};

/** The trip's stops as rows and days of driving, with the row fields chosen and the nights' names. */
export function useTripDays(input: TripDaysInput, t: WorkspaceText) {
  const { stops, timeline, times, weather, shownDrive, placed, nights, leaveAt, ticked } = input;
  const { timed, timeZone, pictures } = input;
  const towns = input.towns.status === "done" ? input.towns.value.source : null;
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
          pictures,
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
      pictures,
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
  // A day's strip waits while the forecast loads; a trip without a departure has none to wait for.
  const stripLoading = timed && input.forecast.status === "loading";
  const listed = useMemo(() => days.map((day) => ({ ...day, stripLoading })), [days, stripLoading]);
  return { canAddNight: freeNights > 0, rowFields, rows, days: listed, nightNames };
}

export type TripDays = ReturnType<typeof useTripDays>;
