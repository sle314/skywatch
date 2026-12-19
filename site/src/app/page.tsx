import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ForecastPage, WorkspaceFallback } from "@/forecast/forecast-page.style";
import { ForecastWorkspace } from "@/forecast/forecast-workspace";

export default async function ComparePage() {
  const t = await getTranslations("forecast");
  return (
    <ForecastPage>
      <Suspense fallback={<WorkspaceFallback label={t("loading")} />}>
        <ForecastWorkspace view="compare" />
      </Suspense>
    </ForecastPage>
  );
}
