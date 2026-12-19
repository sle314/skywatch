import { coordinates } from "@/cities/coordinates";
import type { Translate } from "@/i18n";
import type { City } from "@/weather/types";

export type ForecastView = "compare" | "city";
/** Every view the switcher offers: the two forecast views and the route forecast. */
export type SiteView = ForecastView | "route";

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

/** The view's links, the current one marked. */
export function viewLinks(
  view: SiteView,
  t: Translate<"forecast.compareLink" | "forecast.cityLink" | "forecast.routeLink">,
) {
  return [
    { view: "compare", href: "/", label: t("forecast.compareLink"), current: view === "compare" },
    { view: "city", href: "/city", label: t("forecast.cityLink"), current: view === "city" },
    { view: "route", href: "/route", label: t("forecast.routeLink"), current: view === "route" },
  ] as const;
}

/** A slider's value, which Base UI gives as a number or a one-thumb array. */
export function sliderValue(value: number | readonly number[], fallback: number): number {
  return typeof value === "number" ? value : (value[0] ?? fallback);
}
