import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  PrivacyArticle,
  PrivacyHeading,
  PrivacyLink,
  PrivacySection,
  PrivacyText,
  PrivacyTitle,
  PrivacyUpdated,
} from "@/layout/privacy-page.style";

/** Each section's heading and text keys in `privacy`, in page order. */
const SECTIONS = ["summary", "browser", "account", "services", "hosting", "deleting"] as const;

const LINKS = {
  openMeteo: "https://open-meteo.com/en/terms#privacy",
  graphHopper: "https://www.graphhopper.com/privacy/",
  osm: "https://osmfoundation.org/wiki/Privacy_Policy",
  vercel: "https://vercel.com/legal/privacy-policy",
  neon: "https://neon.com/privacy-policy",
  googlePermissions: "https://myaccount.google.com/connections",
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("privacy") };
}

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  const link = (href: string) => (chunks: ReactNode) => (
    <PrivacyLink href={href}>{chunks}</PrivacyLink>
  );
  const links = Object.fromEntries(Object.entries(LINKS).map(([name, href]) => [name, link(href)]));
  return (
    <PrivacyArticle>
      <PrivacyTitle>{t("title")}</PrivacyTitle>
      <PrivacyUpdated>{t("updated")}</PrivacyUpdated>
      {SECTIONS.map((section) => (
        <PrivacySection key={section}>
          <PrivacyHeading>{t(`${section}.heading`)}</PrivacyHeading>
          <PrivacyText>{t.rich(`${section}.text`, links)}</PrivacyText>
        </PrivacySection>
      ))}
    </PrivacyArticle>
  );
}
