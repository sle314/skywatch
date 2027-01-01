"use client";

import { useTranslations } from "next-intl";
import { TownDialog } from "@/forecast/town-dialog";
import { WorkspacePage } from "@/layout/workspace-page";
import { TripColumns } from "@/trip/comparison/trip-columns";
import { TripSettingsForm } from "@/trip/settings/trip-settings";
import { StopList } from "@/trip/stops/stop-list";
import { DraftClash } from "@/trip/sync/draft-clash";
import { RouteTools } from "@/trip/tools/route-tools";
import { TripBody, TripResults } from "@/trip/trip-workspace.style";
import { useTripWorkspace } from "@/trip/use-trip-workspace";
import { RouteViews } from "@/trip/views/route-views";

/** A trip's settings, its routes, and the weather at each town along the chosen one. Renders in
 * the browser only, under a Suspense boundary, as times are the viewer's own. */
export function TripWorkspace() {
  const t = useTranslations();
  const trip = useTripWorkspace(t);
  return (
    <WorkspacePage view="route" title={trip.heading.title} subtitle={trip.heading.subtitle}>
      <TripBody>
        {trip.clash && <DraftClash {...trip.clash} />}
        <TripSettingsForm {...trip.settings} />
        <TripResults>
          <RouteTools {...trip.tools} />
          <RouteViews
            {...trip.views}
            days={<StopList {...trip.stops} />}
            trips={trip.columns && <TripColumns {...trip.columns} />}
          />
        </TripResults>
      </TripBody>
      <TownDialog {...trip.town} />
    </WorkspacePage>
  );
}
