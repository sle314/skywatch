import type { ForecastView } from "@/forecast/forecast-workspace.helpers";
import type { Translate } from "@/i18n";

export type SiteView = ForecastView | "route";

/** The views' links, the current one marked. */
export function viewSwitcherView(
  view: SiteView,
  t: Translate<"forecast.compareLink" | "forecast.cityLink" | "forecast.routeLink">,
) {
  return [
    { view: "compare", href: "/", label: t("forecast.compareLink"), current: view === "compare" },
    { view: "city", href: "/city", label: t("forecast.cityLink"), current: view === "city" },
    { view: "route", href: "/route", label: t("forecast.routeLink"), current: view === "route" },
  ] as const;
}
