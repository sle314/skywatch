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
  ViewLink,
  ViewNav,
  ViewSubtitle,
  ViewTitle,
} from "@/forecast/forecast-controls.style";
import { type ForecastView, viewLinks } from "@/forecast/forecast-workspace.helpers";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";

const DAYS_LABEL = "forecast-days-label";

/** The view's title, the switch between views, and how many days to show. */
export function ForecastControls({
  view,
  title,
  subtitle,
  days,
  onDaysChange,
  menu,
}: {
  view: ForecastView;
  title: string;
  subtitle: string;
  days: number;
  onDaysChange: (value: number | readonly number[]) => void;
  /** Shown before the title: the city panel's button on phones. */
  menu: ReactNode;
}) {
  const t = useTranslations();
  const links = viewLinks(view, t);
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
        <ViewNav label={t("forecast.views")}>
          {links.map((link) => (
            <ViewLink key={link.view} href={link.href} view={link.view} current={link.current}>
              {link.label}
            </ViewLink>
          ))}
        </ViewNav>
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
