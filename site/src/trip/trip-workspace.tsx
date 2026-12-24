"use client";

import { useTranslations } from "next-intl";
import { TownDialog } from "@/forecast/town-dialog";
import { ViewSwitcher } from "@/layout/view-switcher";
import { DraftClash } from "@/trip/draft-clash";
import { RouteTools } from "@/trip/route-tools";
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
        {trip.clash && <DraftClash {...trip.clash} />}
        <TripSettingsForm {...trip.settings} />
        <TripResults>
          <RouteTools {...trip.tools} />
          <StopList {...trip.stops} />
        </TripResults>
      </TripBody>
      <TownDialog {...trip.town} />
    </TripLayout>
  );
}
