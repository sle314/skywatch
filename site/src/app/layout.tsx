import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { RootBody, RootHtml, RootMain, SkipLink } from "@/layout/root.style";
import { SiteHeader } from "@/layout/site-header";
import { themeScript } from "@/layout/theme";
import { metadataBase } from "@/shared/site-url";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("site");
  return {
    metadataBase,
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("description"),
    openGraph: { siteName: t("name"), type: "website", description: t("description") },
  };
}

// Copies of --background in globals.css; change both together.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7fafe" },
    { media: "(prefers-color-scheme: dark)", color: "#090f1a" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("site");
  // Only the namespaces client components read are sent to the browser.
  const {
    theme,
    error,
    views,
    forecast,
    day,
    detail,
    conditions,
    compass,
    cities,
    savedLists,
    lists,
    trip,
    town,
    account,
  } = await getMessages();
  return (
    <RootHtml sans={GeistSans} mono={GeistMono}>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant script, no user input */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <RootBody>
        <SkipLink>{t("skipToContent")}</SkipLink>
        <NextIntlClientProvider
          messages={{
            theme,
            error,
            views,
            forecast,
            day,
            detail,
            conditions,
            compass,
            cities,
            savedLists,
            lists,
            trip,
            town,
            account,
          }}
        >
          <SiteHeader />
          <RootMain>{children}</RootMain>
        </NextIntlClientProvider>
      </RootBody>
    </RootHtml>
  );
}
