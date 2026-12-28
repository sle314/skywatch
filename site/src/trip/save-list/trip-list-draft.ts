import { routeListDraft } from "@/trip/save-list/route-list.helpers";
import type { TripCore } from "@/trip/use-trip-core";

/** The city list the trip on show would save as, or null before its stops are placed. */
export function tripListDraft(core: TripCore) {
  const { stops, addressPlaces, nights, timeline, timed, departure, timeZone, leaveAt } = core;
  if (!stops) return null;
  return routeListDraft(
    stops,
    { ...addressPlaces, nights },
    timeline,
    timed ? departure : null,
    timeZone,
    leaveAt,
    {
      // The values the list's towns and days come from: the address's spacing and departure,
      // the hours, nights and leaving times as shown, the route found.
      shown: {
        ...core.settings,
        ...addressPlaces,
        drive: core.shownDrive,
        nights,
        leaveAt,
        route: core.selected,
      },
      ticked: core.ticked,
    },
  );
}

export type TripListDraft = ReturnType<typeof tripListDraft>;
