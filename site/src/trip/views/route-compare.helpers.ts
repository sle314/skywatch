import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { loadedStart, placesStamp } from "@/cities/working-trip";

/** The Compare tab's towns and shown day, and the `stamp` of the route's towns they came from. */
export interface RouteCompare {
  stamp: string;
  cities: ListCity[];
  date: string | null;
}

/** The Compare tab as the route's towns open in it: on their first day moved into the `dates`
 * the stepper offers, as a saved list opens. */
export const routeCompareStart = (
  draft: Pick<SavedCityList, "start" | "cities">,
  dates: string[],
): RouteCompare => ({
  stamp: placesStamp(draft),
  cities: draft.cities,
  date: loadedStart(draft, dates) ?? null,
});
