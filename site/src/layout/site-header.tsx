import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AccountMenu } from "@/accounts/account-menu";
import {
  SiteHeaderBar,
  SiteHeaderLink,
  SiteHeaderRow,
  SiteNameLink,
} from "@/layout/site-header.style";
import { ThemeToggle } from "@/layout/theme-toggle";

export async function SiteHeader() {
  const t = await getTranslations("site");
  return (
    <SiteHeaderBar>
      <SiteHeaderRow>
        <SiteNameLink href="/">{t("name")}</SiteNameLink>
        <Suspense fallback={null}>
          <AccountMenu />
        </Suspense>
        <SiteHeaderLink href="/privacy">{t("privacy")}</SiteHeaderLink>
        <ThemeToggle />
      </SiteHeaderRow>
    </SiteHeaderBar>
  );
}
