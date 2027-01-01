import { useMemo } from "react";
import { routesHeld } from "@/routing/route-api";
import { parseTrip } from "@/trip/address/trip-url";
import { columnView } from "@/trip/comparison/trip-column.helpers";
import { useTripDays } from "@/trip/stops/use-trip-days";
import type { WorkspaceText } from "@/trip/use-trip-core";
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
  t: WorkspaceText,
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
  const { drive, nights, leaveAt, timed } = settings;
  const { days } = useTripDays(
    { ...plan, shownDrive: drive, nights, leaveAt, timed, pictures: false },
    t,
  );
  return columnView({ number, trip, selected: false, plan, now, move, remove, select, days }, t);
}
