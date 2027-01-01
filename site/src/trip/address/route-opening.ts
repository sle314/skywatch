import { tabStorage } from "@/shared/page-storage";
import { savePicked } from "@/trip/address/trip-storage";
import { comparisonMarks } from "@/trip/comparison/comparison-marks";
import { type RouteListTie, retie, saveTie } from "@/trip/save-list/route-list-tie";
import { highlightsStore } from "@/weather/highlights-store";

highlightsStore.onOutsideChange((ticked) => retie(tabStorage(), ticked));

let openings = 0;
let unshown = false;
const listeners = new Set<() => void>();

/** Trips opened into the route view from another view (a saved list), counted so a route view
 * kept alive, hidden, drops places picked in it but not searched, even when the trip opened
 * names the same places as the one it shows. */
export const routeOpenings = {
  subscribe(onChange: () => void) {
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  },
  getSnapshot: () => openings,
  getServerSnapshot: () => 0,
  /** Before going to the trip's address: also forgets the places kept for a route page Next has
   * dropped from memory, which would otherwise come back over it, and ties the route to the list
   * it opens (`tie`), for its Save dialog to update. */
  open(tie: RouteListTie, trip: string) {
    savePicked(tabStorage(), null);
    saveTie(tabStorage(), tie);
    openings += 1;
    unshown = true;
    comparisonMarks.mark({ kind: "opened", trip });
    for (const onChange of listeners) onChange();
  },
  /** Whether a trip was opened since the route view last showed: one just chosen, even when it
   * names the tab's own trip. */
  unshown: () => unshown,
  /** The route view showed what was opened. */
  shown() {
    unshown = false;
    comparisonMarks.dropOpened();
  },
};
