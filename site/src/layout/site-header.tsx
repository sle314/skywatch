import { getTranslations } from "next-intl/server";
import { SiteHeaderBar, SiteHeaderRow, SiteNameLink } from "@/layout/site-header.style";
import { ThemeToggle } from "@/layout/theme-toggle";

export async function SiteHeader() {
  const t = await getTranslations();
  return (
    <SiteHeaderBar>
      <SiteHeaderRow>
        <SiteNameLink href="/">{t("site.name")}</SiteNameLink>
        <ThemeToggle
          labels={{
            system: t("theme.system"),
            light: t("theme.light"),
            dark: t("theme.dark"),
          }}
          toggleLabels={{
            system: t("theme.toggle", { current: t("theme.system") }),
            light: t("theme.toggle", { current: t("theme.light") }),
            dark: t("theme.toggle", { current: t("theme.dark") }),
          }}
        />
      </SiteHeaderRow>
    </SiteHeaderBar>
  );
}
