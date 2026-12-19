import { useTranslations } from "next-intl";
import { type SiteView, viewLinks } from "@/forecast/forecast-workspace.helpers";
import { ViewLink, ViewNav } from "@/forecast/view-switcher.style";

/** Links between the comparison, the single city and the route forecast. */
export function ViewSwitcher({ view }: { view: SiteView }) {
  const t = useTranslations();
  const links = viewLinks(view, t);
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
