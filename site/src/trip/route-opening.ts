import { tabStorage } from "@/shared/page-storage";
import { savePicked } from "@/trip/trip-storage";

let openings = 0;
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
  count: () => openings,
  /** Before going to the trip's address: also forgets the places kept for a route page Next has
   * dropped from memory, which would otherwise come back over it. */
  open() {
    savePicked(tabStorage(), null);
    openings += 1;
    for (const onChange of listeners) onChange();
  },
};
