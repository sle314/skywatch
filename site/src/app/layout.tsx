import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { RootBody, RootHtml, RootMain } from "@/layout/root.style";
import { SiteHeader } from "@/layout/site-header";
import { themeScript } from "@/layout/theme";
import { metadataBase } from "@/shared/site-url";
import "./globals.css";

const sans = Geist({ variable: "--font-sans", subsets: ["latin", "latin-ext"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("site");
  return {
    metadataBase,
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("description"),
    openGraph: { siteName: t("name"), type: "website", description: t("description") },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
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
    <RootHtml sans={sans} mono={mono}>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant script, no user input */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <RootBody>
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
