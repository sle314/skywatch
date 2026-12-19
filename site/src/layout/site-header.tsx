import { getTranslations } from "next-intl/server";
import { SiteHeaderBar, SiteHeaderRow, SiteNameLink } from "@/layout/site-header.style";
import { ThemeToggle } from "@/layout/theme-toggle";

export async function SiteHeader() {
  const t = await getTranslations("site");
  return (
    <SiteHeaderBar>
      <SiteHeaderRow>
        <SiteNameLink href="/">{t("name")}</SiteNameLink>
        <ThemeToggle />
      </SiteHeaderRow>
    </SiteHeaderBar>
  );
}
