import { coordinates } from "@/cities/coordinates";
import type { Translate } from "@/i18n";
import type { City } from "@/weather/types";

export type SearchText = Translate<"cities.addCity" | "cities.chooseCity">;

/** The results to show; `choose` names them for picking one place rather than adding to a list. */
export function searchResultsView(results: City[], t: SearchText, choose = false) {
  return results.map((city) => ({
    city,
    label: t(choose ? "cities.chooseCity" : "cities.addCity", {
      name: city.name,
      country: city.country,
    }),
    coordinates: coordinates(city, 2),
  }));
}
