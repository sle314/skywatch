import { useTownOpener } from "@/forecast/use-town-dialog";
import type { StopTimes } from "@/trip/days/timeline";
import { townOpening } from "@/trip/stops/stop-rows.helpers";
import type { Stop } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";

/** The one town forecast that the stop list's buttons and the map's pins open. */
export function useTownOpening(stops: Stop[] | null, times: StopTimes | null, t: TripText) {
  const town = useTownOpener();
  const townAt = (index: number) => {
    const stop = stops?.[index];
    return stop ? townOpening(stop, index, times, t, null) : null;
  };
  const openTown = (index: number, opener: HTMLElement, date?: string) => {
    const opening = townAt(index);
    if (!opening) return;
    town.show(date ? { ...opening, opener, date, reach: date } : { ...opening, opener });
  };
  return { town, townAt, openTown };
}

export type TownOpener = ReturnType<typeof useTownOpening>;
