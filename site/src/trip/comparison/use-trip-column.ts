import { useMemo } from "react";
import { routesHeld } from "@/routing/route-api";
import { parseTrip } from "@/trip/address/trip-url";
import { type ColumnText, columnView } from "@/trip/comparison/trip-column.helpers";
import { useTripPlan } from "@/trip/use-trip-plan";

/** A compared trip other than the one shown: its own plan, searched only once allowed or when
 * this page already holds its routes. */
export function useOtherColumn(
  {
    trip,
    number,
    now,
    searchAllowed,
    remove,
    move,
    select,
  }: {
    trip: string;
    number: number;
    now: Date;
    searchAllowed: boolean;
    remove: () => void;
    move: (next: string) => void;
    select: { run: () => void; refused: string | null };
  },
  t: ColumnText,
) {
  const settings = useMemo(() => parseTrip(new URLSearchParams(trip)), [trip]);
  const plan = useTripPlan(settings, {
    drive: settings.drive,
    nights: settings.nights,
    leaveAt: settings.leaveAt,
    now,
    askHeights: false,
    held: false,
    searchable: searchAllowed || routesHeld(settings),
  });
  return columnView({ number, trip, selected: false, plan, now, move, remove, select }, t);
}
