import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ForecastWorkspace } from "@/forecast/forecast-workspace";
import { PageFrame, SidebarFallback } from "@/layout/page-frame.style";
import { pageMetadata } from "@/layout/page-metadata";

export const generateMetadata = pageMetadata("city");

export default async function CityPage() {
  const t = await getTranslations("forecast");
  return (
    <PageFrame>
      <Suspense fallback={<SidebarFallback label={t("loading")} />}>
        <ForecastWorkspace view="city" />
      </Suspense>
    </PageFrame>
  );
}
