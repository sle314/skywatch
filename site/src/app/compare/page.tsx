import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ForecastWorkspace } from "@/forecast/forecast-workspace";
import { PageFrame, SidebarFallback } from "@/layout/page-frame.style";
import { pageMetadata } from "@/layout/page-metadata";

export const generateMetadata = pageMetadata("compare");

export default async function ComparePage() {
  const t = await getTranslations("forecast");
  return (
    <PageFrame>
      <Suspense fallback={<SidebarFallback label={t("loading")} />}>
        <ForecastWorkspace view="compare" />
      </Suspense>
    </PageFrame>
  );
}
