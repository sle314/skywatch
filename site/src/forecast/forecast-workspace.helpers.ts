import { coordinates } from "@/cities/coordinates";
import type { Translate } from "@/i18n";
import type { SiteView } from "@/layout/view-switcher.helpers";
import type { City } from "@/weather/types";

export type ForecastView = Exclude<SiteView, "route">;

export const DEFAULT_DAYS = 10;

export type HeadingText = Translate<
  | "forecast.compareTitle"
  | "forecast.compareSubtitle"
  | "forecast.cityTitle"
  | "forecast.citySubtitle"
  | "forecast.noCityTitle"
  | "forecast.noCitySubtitle"
>;

/** The city whose forecast is shown alone: the chosen one, else the first. */
export function selectedCity(cities: City[], selectedId: string | null): City | null {
  return cities.find((city) => city.id === selectedId) ?? cities[0] ?? null;
}

export function workspaceHeading(
  view: ForecastView,
  cities: City[],
  city: City | null,
  t: HeadingText,
) {
  if (view === "compare") {
    return {
      title: t("forecast.compareTitle"),
      subtitle: t("forecast.compareSubtitle", { count: cities.length }),
    };
  }
  if (!city) return { title: t("forecast.noCityTitle"), subtitle: t("forecast.noCitySubtitle") };
  return {
    title: t("forecast.cityTitle", { name: city.name }),
    subtitle: t("forecast.citySubtitle", { coordinates: coordinates(city), country: city.country }),
  };
}
