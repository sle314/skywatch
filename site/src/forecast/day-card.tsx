"use client";

import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { dayCardView } from "@/forecast/day-card.helpers";
import {
  CompactChance,
  CompactCondition,
  CompactPeriod,
  CompactPeriods,
  CompactTime,
  DayCardFrame,
  DayCardHeader,
  DayDate,
  DayHeading,
  DayName,
  DayRange,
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
  TodayTag,
  WeatherTag,
} from "@/forecast/day-card.style";
import type { CardDay } from "@/weather/types";
import { Chance, ConditionIcon, HourMarkTag, Temperature } from "@/weather/weather-marks";

/** One day's five periods at a glance; `marks` label hours picked out on it. */
export function DayCard({
  day,
  marks,
  onOpen,
  openLabel,
  ref,
}: {
  day: CardDay;
  marks?: string[];
  /** Called with the card's button, which focus can go back to. */
  onOpen?: (button: HTMLButtonElement) => void;
  openLabel?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations();
  const view = dayCardView(day, t, marks);
  return (
    <DayCardFrame ref={ref} onOpen={onOpen} label={openLabel} marked={view.marked}>
      <DayCardHeader>
        <DayHeading>
          <DayName>{view.weekday}</DayName>
          <DayDate>{view.date}</DayDate>
        </DayHeading>
        <DaySummary>
          {view.marks.map((mark) => (
            <HourMarkTag key={mark}>{mark}</HourMarkTag>
          ))}
          {view.tags.snow && <WeatherTag tag="snow">{t("day.snow")}</WeatherTag>}
          {view.tags.rain && <WeatherTag tag="rain">{t("day.rain")}</WeatherTag>}
          {view.tags.storm && <WeatherTag tag="storm">{t("day.storm")}</WeatherTag>}
          {view.tags.ice && <WeatherTag tag="ice">{t("day.ice")}</WeatherTag>}
          {view.tags.hail && <WeatherTag tag="hail">{t("day.hail")}</WeatherTag>}
          {view.tags.wind && <WeatherTag tag="wind">{t("day.strongWind")}</WeatherTag>}
          <DayRange>
            <Temperature band={view.min.band} size="sm">
              {view.min.text}
            </Temperature>
            <RangeSeparator />
            <Temperature band={view.max.band} size="sm">
              {view.max.text}
            </Temperature>
          </DayRange>
        </DaySummary>
      </DayCardHeader>
      <PeriodRow>
        {view.missingBefore.map((key) => (
          <PeriodCell key={key}>
            <EmptyPeriod />
          </PeriodCell>
        ))}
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
        {view.missingAfter.map((key) => (
          <PeriodCell key={key}>
            <EmptyPeriod />
          </PeriodCell>
        ))}
      </PeriodRow>
    </DayCardFrame>
  );
}

/** One day's five periods one under another, small enough to sit several to a row; `dated` heads
 * it with its date, where nothing beside it tells the day. */
export function CompactDayCard({
  day,
  marks,
  today = false,
  dated = false,
  onOpen,
  openLabel,
}: {
  day: CardDay;
  marks?: string[];
  today?: boolean;
  dated?: boolean;
  /** Called with the card's button, which focus can go back to. */
  onOpen: (button: HTMLButtonElement) => void;
  openLabel: string;
}) {
  const t = useTranslations();
  const view = dayCardView(day, t, marks);
  return (
    <DayCardFrame onOpen={onOpen} label={openLabel} marked={view.marked} today={today} compact>
      <DayCardHeader compact>
        {dated && (
          <DayHeading>
            <DayName>{view.weekday}</DayName>
            <DayDate>{view.date}</DayDate>
          </DayHeading>
        )}
        {today && <TodayTag>{t("forecast.today")}</TodayTag>}
        {view.marks.map((mark) => (
          <HourMarkTag key={mark}>{mark}</HourMarkTag>
        ))}
        <DayRange>
          <Temperature band={view.min.band} size="sm">
            {view.min.text}
          </Temperature>
          <RangeSeparator />
          <Temperature band={view.max.band} size="sm">
            {view.max.text}
          </Temperature>
        </DayRange>
        {view.tags.snow && <WeatherTag tag="snow">{t("day.snow")}</WeatherTag>}
        {view.tags.rain && <WeatherTag tag="rain">{t("day.rain")}</WeatherTag>}
        {view.tags.storm && <WeatherTag tag="storm">{t("day.storm")}</WeatherTag>}
        {view.tags.ice && <WeatherTag tag="ice">{t("day.ice")}</WeatherTag>}
        {view.tags.hail && <WeatherTag tag="hail">{t("day.hail")}</WeatherTag>}
        {view.tags.wind && <WeatherTag tag="wind">{t("day.strongWind")}</WeatherTag>}
      </DayCardHeader>
      <CompactPeriods>
        {view.missingBefore.map((key) => (
          <CompactPeriod key={key}>
            <EmptyPeriod />
          </CompactPeriod>
        ))}
        {view.periods.map((period) => (
          <CompactPeriod key={period.hour} kind={period.kind}>
            <CompactTime>{period.time}</CompactTime>
            <ConditionIcon kind={period.kind} />
            <CompactCondition>{period.condition}</CompactCondition>
            <Temperature band={period.temperature.band} size="md">
              {period.temperature.text}
            </Temperature>
            <CompactChance label={t("day.chance")}>
              <Chance level={period.chance.level}>{period.chance.text}</Chance>
            </CompactChance>
          </CompactPeriod>
        ))}
        {view.missingAfter.map((key) => (
          <CompactPeriod key={key}>
            <EmptyPeriod />
          </CompactPeriod>
        ))}
      </CompactPeriods>
    </DayCardFrame>
  );
}
