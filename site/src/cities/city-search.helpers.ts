import { coordinates } from "@/cities/coordinates";
import type { Translate } from "@/i18n";
import type { City } from "@/weather/types";

export function searchResultsView(results: City[], t: Translate<"cities.addCity">) {
  return results.map((city) => ({
    city,
    label: t("cities.addCity", { name: city.name, country: city.country }),
    coordinates: coordinates(city, 2),
  }));
}
