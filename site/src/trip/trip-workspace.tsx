"use client";

import { useTranslations } from "next-intl";
import { ViewSwitcher } from "@/layout/view-switcher";
import { DepartureAdvice } from "@/trip/departure-advice";
import { RouteGraph } from "@/trip/route-graph";
import { RoutePicker } from "@/trip/route-picker";
import { StopList } from "@/trip/stop-list";
import { TripSettingsForm } from "@/trip/trip-settings";
import {
  TripBody,
  TripHeader,
  TripLayout,
  TripResults,
  TripSubtitle,
  TripTitle,
  TripTitleBlock,
} from "@/trip/trip-workspace.style";
import { useTripWorkspace } from "@/trip/use-trip-workspace";

/** A trip's settings, its routes, and the weather at each town along the chosen one. Renders in
 * the browser only, under a Suspense boundary, as times are the viewer's own. */
export function TripWorkspace() {
  const t = useTranslations();
  const trip = useTripWorkspace(t);
  return (
    <TripLayout>
      <TripHeader>
        <TripTitleBlock>
          <TripTitle>{trip.heading.title}</TripTitle>
          <TripSubtitle>{trip.heading.subtitle}</TripSubtitle>
        </TripTitleBlock>
        <ViewSwitcher view="route" />
      </TripHeader>
      <TripBody>
        <TripSettingsForm {...trip.settings} />
        <TripResults>
          <RoutePicker {...trip.routes} />
          <RouteGraph graph={trip.graph} />
          <DepartureAdvice trip={trip.advice} />
          <StopList {...trip.stops} />
        </TripResults>
      </TripBody>
    </TripLayout>
  );
}
