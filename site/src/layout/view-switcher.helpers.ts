import type { Translate } from "@/i18n";

export type SiteView = "compare" | "city" | "route" | "lists";

/** The views' links, the current one marked; Compare cities' and Single city's carry `shared`,
 * the address state they share ("?date=2026-12-20"). */
export function viewSwitcherView(view: SiteView, t: Translate<`views.${SiteView}`>, shared = "") {
  return [
    { view: "route", href: "/", label: t("views.route"), current: view === "route" },
    {
      view: "compare",
      href: `/compare${shared}`,
      label: t("views.compare"),
      current: view === "compare",
    },
    { view: "city", href: `/city${shared}`, label: t("views.city"), current: view === "city" },
    { view: "lists", href: "/lists", label: t("views.lists"), current: view === "lists" },
  ] as const;
}
