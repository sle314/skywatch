import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { RoutePage, TripFallback } from "@/trip/route-page.style";
import { TripWorkspace } from "@/trip/trip-workspace";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages");
  return { title: t("route") };
}

export default async function RouteForecastPage() {
  const t = await getTranslations("trip");
  return (
    <RoutePage>
      <Suspense fallback={<TripFallback label={t("loading")} />}>
        <TripWorkspace />
      </Suspense>
    </RoutePage>
  );
}
