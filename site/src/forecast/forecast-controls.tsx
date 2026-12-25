"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  ControlsBar,
  ControlsRow,
  DaysControl,
  DaysLabel,
  DaysSlider,
  DaysValue,
  TitleBlock,
  TitleRow,
  ViewSubtitle,
  ViewTitle,
} from "@/forecast/forecast-controls.style";
import type { ForecastView } from "@/forecast/forecast-workspace.helpers";
import { ViewSwitcher } from "@/layout/view-switcher";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";

const DAYS_LABEL = "forecast-days-label";

/** The view's title, the switch between views, and how many days to show. */
export function ForecastControls({
  view,
  title,
  subtitle,
  days,
  onDaysChange,
  shared,
  menu,
}: {
  view: ForecastView;
  title: string;
  subtitle: string;
  days: number;
  onDaysChange: (value: number | readonly number[]) => void;
  /** The address state the other forecast view's link carries. */
  shared: string;
  /** Shown before the title: the city panel's button on phones. */
  menu: ReactNode;
}) {
  const t = useTranslations();
  return (
    <ControlsBar>
      <TitleRow>
        {menu}
        <TitleBlock>
          <ViewTitle>{title}</ViewTitle>
          <ViewSubtitle>{subtitle}</ViewSubtitle>
        </TitleBlock>
      </TitleRow>
      <ControlsRow>
        <ViewSwitcher view={view} shared={shared} />
        <DaysControl>
          <DaysLabel id={DAYS_LABEL}>{t("forecast.days")}</DaysLabel>
          <DaysSlider
            value={days}
            min={1}
            max={MAX_FORECAST_DAYS}
            labelledBy={DAYS_LABEL}
            onChange={onDaysChange}
          />
          <DaysValue>{t("forecast.daysValue", { days })}</DaysValue>
        </DaysControl>
      </ControlsRow>
    </ControlsBar>
  );
}
