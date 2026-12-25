"use client";

import { useTranslations } from "next-intl";
import { CitySidebar, MobileCitySidebar } from "@/cities/city-sidebar";
import { CityView } from "@/forecast/city-view";
import { CompareView } from "@/forecast/compare-view";
import { ForecastControls } from "@/forecast/forecast-controls";
import type { ForecastView } from "@/forecast/forecast-workspace.helpers";
import { Workspace, WorkspaceColumn } from "@/forecast/forecast-workspace.style";
import { useForecastWorkspace } from "@/forecast/use-forecast-workspace";

/** The cities beside their forecast, compared day by day or one city at a time. Renders in the
 * browser only, under a Suspense boundary, as the cities are kept in its storage. */
export function ForecastWorkspace({ view }: { view: ForecastView }) {
  const t = useTranslations();
  const workspace = useForecastWorkspace(view, t);
  return (
    <Workspace>
      <CitySidebar {...workspace.panel} />
      <WorkspaceColumn>
        <ForecastControls
          view={view}
          title={workspace.heading.title}
          subtitle={workspace.heading.subtitle}
          days={workspace.days}
          onDaysChange={workspace.changeDays}
          shared={workspace.shared}
          menu={<MobileCitySidebar {...workspace.panel} />}
        />
        {workspace.compare ? (
          <CompareView
            cities={workspace.panel.cities}
            dates={workspace.dates}
            date={workspace.date}
            onSelectDate={workspace.selectDate}
            onDayChange={workspace.setCityDay}
            onClearDays={workspace.clearDays}
          />
        ) : (
          <CityView
            city={workspace.city}
            days={workspace.days}
            date={workspace.date}
            onSelectDate={workspace.selectDate}
          />
        )}
      </WorkspaceColumn>
    </Workspace>
  );
}
