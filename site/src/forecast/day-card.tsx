"use client";

import { useTranslations } from "next-intl";
import { dayCardView } from "@/forecast/day-card.helpers";
import {
  DayCardFrame,
  DayCardHeader,
  DayDate,
  DayHeading,
  DayName,
  DaySummary,
  EmptyPeriod,
  PeriodCell,
  PeriodCondition,
  PeriodFact,
  PeriodFacts,
  PeriodName,
  PeriodRow,
  PeriodTemperature,
  PeriodTime,
  RangeSeparator,
  WeatherTag,
} from "@/forecast/day-card.style";
import { Chance, ConditionIcon, Temperature } from "@/forecast/weather-marks";
import type { DayForecast } from "@/weather/types";

/** One day's five periods at a glance. */
export function DayCard({
  day,
  onOpen,
  openLabel,
}: {
  day: DayForecast;
  onOpen?: () => void;
  openLabel?: string;
}) {
  const t = useTranslations();
  const view = dayCardView(day, t);
  return (
    <DayCardFrame onOpen={onOpen} label={openLabel}>
      <DayCardHeader>
        <DayHeading>
          <DayName>{view.weekday}</DayName>
          <DayDate>{view.date}</DayDate>
        </DayHeading>
        <DaySummary>
          {view.tags.snow && <WeatherTag tag="snow">{t("day.snow")}</WeatherTag>}
          {view.tags.rain && <WeatherTag tag="rain">{t("day.rain")}</WeatherTag>}
          {view.tags.storm && <WeatherTag tag="storm">{t("day.storm")}</WeatherTag>}
          <Temperature band={view.min.band} size="sm">
            {view.min.text}
          </Temperature>
          <RangeSeparator />
          <Temperature band={view.max.band} size="sm">
            {view.max.text}
          </Temperature>
        </DaySummary>
      </DayCardHeader>
      <PeriodRow>
        {view.periods.map((period) => (
          <PeriodCell key={period.hour} kind={period.kind}>
            <PeriodName>{period.name}</PeriodName>
            <PeriodTime>{period.time}</PeriodTime>
            <ConditionIcon kind={period.kind} boxed />
            <PeriodTemperature>
              <Temperature band={period.temperature.band} size="lg">
                {period.temperature.text}
              </Temperature>
            </PeriodTemperature>
            <PeriodCondition>{period.condition}</PeriodCondition>
            <PeriodFacts>
              <PeriodFact fact="chance" label={t("day.chance")}>
                <Chance level={period.chance.level}>{period.chance.text}</Chance>
              </PeriodFact>
              <PeriodFact fact="wind" label={t("day.wind")}>
                {period.wind}
              </PeriodFact>
              <PeriodFact fact="humidity" label={t("day.humidity")}>
                {period.humidity}
              </PeriodFact>
            </PeriodFacts>
          </PeriodCell>
        ))}
        {view.missing.map((key) => (
          <PeriodCell key={key}>
            <EmptyPeriod />
          </PeriodCell>
        ))}
      </PeriodRow>
    </DayCardFrame>
  );
}
