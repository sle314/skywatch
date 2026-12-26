import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageFrame, StackFallback } from "@/layout/page-frame.style";
import { pageMetadata } from "@/layout/page-metadata";
import { TripWorkspace } from "@/trip/trip-workspace";

export const generateMetadata = pageMetadata("route");

export default async function RouteForecastPage() {
  const t = await getTranslations("trip");
  return (
    <PageFrame>
      <Suspense fallback={<StackFallback label={t("loading")} />}>
        <TripWorkspace />
      </Suspense>
    </PageFrame>
  );
}
