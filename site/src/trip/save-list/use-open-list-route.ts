import { useRouter } from "next/navigation";
import type { SavedCityList } from "@/cities/list-validation";
import { routeOpenings } from "@/trip/address/route-opening";
import { parseTrip, tripQuery } from "@/trip/address/trip-url";
import { listRouteOpening } from "@/trip/save-list/route-list.helpers";
import { tieTo } from "@/trip/save-list/route-list-tie";
import { highlightsStore } from "@/weather/highlights-store";

/** Opens a saved list in the route view, replacing its trip and any places picked there, and
 * ticking the weather it was saved with. */
export function useOpenListRoute() {
  const router = useRouter();
  return (list: SavedCityList) => {
    const opening = listRouteOpening(list, new Date());
    if (opening === null) return;
    if (opening.highlights) highlightsStore.choose(opening.highlights);
    const trip = opening.href.slice("/?".length);
    const tie = tieTo(list, opening.start, highlightsStore.getSnapshot(), trip);
    routeOpenings.open(tie, tripQuery(parseTrip(new URLSearchParams(trip))));
    router.push(opening.href);
  };
}
