import type { Translate } from "@/i18n";

export type SiteView = "compare" | "city" | "route";

/** The views' links, the current one marked. */
export function viewSwitcherView(view: SiteView, t: Translate<`views.${SiteView}`>) {
  return [
    { view: "compare", href: "/", label: t("views.compare"), current: view === "compare" },
    { view: "city", href: "/city", label: t("views.city"), current: view === "city" },
    { view: "route", href: "/route", label: t("views.route"), current: view === "route" },
  ] as const;
}
