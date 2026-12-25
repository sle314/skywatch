import { useTranslations } from "next-intl";
import { type SiteView, viewSwitcherView } from "@/layout/view-switcher.helpers";
import { ViewLink, ViewNav } from "@/layout/view-switcher.style";

/** Links between the comparison, the single city and the route forecast; `shared` is the address
 * state the comparison and the single city carry over to each other. */
export function ViewSwitcher({ view, shared }: { view: SiteView; shared?: string }) {
  const t = useTranslations();
  const links = viewSwitcherView(view, t, shared);
  return (
    <ViewNav label={t("views.label")}>
      {links.map((link) => (
        <ViewLink key={link.view} href={link.href} view={link.view} current={link.current}>
          {link.label}
        </ViewLink>
      ))}
    </ViewNav>
  );
}
