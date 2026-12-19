import { useTranslations } from "next-intl";
import { type SiteView, viewSwitcherView } from "@/forecast/view-switcher.helpers";
import { ViewLink, ViewNav } from "@/forecast/view-switcher.style";

/** Links between the comparison, the single city and the route forecast. */
export function ViewSwitcher({ view }: { view: SiteView }) {
  const t = useTranslations();
  const links = viewSwitcherView(view, t);
  return (
    <ViewNav label={t("forecast.views")}>
      {links.map((link) => (
        <ViewLink key={link.view} href={link.href} view={link.view} current={link.current}>
          {link.label}
        </ViewLink>
      ))}
    </ViewNav>
  );
}
