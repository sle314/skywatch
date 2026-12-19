"use client";

import { useTranslations } from "next-intl";
import { dayDetailView } from "@/forecast/day-detail.helpers";
import {
  BackButton,
  ConditionCell,
  DetailBody,
  DetailDate,
  DetailHeader,
  DetailHeading,
  DetailPanel,
  DetailRange,
  DetailTitle,
  Fact,
  FactIcon,
  HeadCell,
  HeadRow,
  HourCondition,
  HourFacts,
  HourItem,
  HourList,
  HourlyPanel,
  HourlyTitle,
  HourMain,
  HourTable,
  HourTableRow,
  HourTableScroll,
  HourTime,
  NumberCell,
  RangeSeparator,
  SummaryCard,
  SummaryGrid,
  TimeCell,
  Warning,
  WindDirection,
} from "@/forecast/day-detail.style";
import { Chance, ConditionIcon, Temperature } from "@/forecast/weather-marks";
import type { DayForecast } from "@/weather/types";

/** Every hour of one day, with the day's totals above. */
export function DayDetail({ day, onBack }: { day: DayForecast; onBack: () => void }) {
  const t = useTranslations();
  const view = dayDetailView(day, t);
  return (
    <DetailPanel>
      <DetailHeader>
        <BackButton onClick={onBack}>{t("detail.back")}</BackButton>
        <DetailHeading>
          <DetailTitle>{view.weekday}</DetailTitle>
          <DetailDate>{view.date}</DetailDate>
        </DetailHeading>
        <DetailRange>
          <Temperature band={view.min.band} size="lg">
            {view.min.text}
          </Temperature>
          <RangeSeparator />
          <Temperature band={view.max.band} size="lg">
            {view.max.text}
          </Temperature>
        </DetailRange>
      </DetailHeader>
      <DetailBody>
        <SummaryGrid>
          {view.summaries.map((summary) => (
            <SummaryCard
              key={summary.key}
              summary={summary.key}
              label={summary.label}
              highlight={summary.highlight}
            >
              {summary.value}
            </SummaryCard>
          ))}
        </SummaryGrid>
        <HourlyPanel>
          <HourlyTitle>{t("detail.hourly")}</HourlyTitle>
          <HourList>
            {view.hours.map((hour) => (
              <HourItem key={hour.hour} kind={hour.kind}>
                <HourMain>
                  <HourTime>{hour.time}</HourTime>
                  <ConditionIcon kind={hour.kind} />
                  <Temperature band={hour.temperature.band} size="md">
                    {hour.temperature.text}
                  </Temperature>
                  <Temperature band={hour.feelsLikeNote.band}>
                    {hour.feelsLikeNote.text}
                  </Temperature>
                  <HourCondition>{hour.condition}</HourCondition>
                </HourMain>
                <HourFacts>
                  <Chance level={hour.chance.level}>
                    <FactIcon fact="chance" />
                    {hour.chance.text}
                  </Chance>
                  <Fact>
                    <FactIcon fact="wind" />
                    {hour.windSpeed}
                  </Fact>
                  {hour.strongGusts && <Warning tone="strong">{hour.strongGusts}</Warning>}
                  <Fact>{hour.humidityShort}</Fact>
                  {hour.notableUv && (
                    <Warning tone={hour.notableUv.tone}>{hour.notableUv.text}</Warning>
                  )}
                </HourFacts>
              </HourItem>
            ))}
          </HourList>
          <HourTableScroll>
            <HourTable>
              <thead>
                <HeadRow>
                  <HeadCell start>{t("detail.time")}</HeadCell>
                  <HeadCell start>{t("detail.condition")}</HeadCell>
                  <HeadCell>{t("detail.temperature")}</HeadCell>
                  <HeadCell>{t("detail.feels")}</HeadCell>
                  <HeadCell>{t("detail.chance")}</HeadCell>
                  <HeadCell>{t("detail.precipitation")}</HeadCell>
                  <HeadCell>{t("detail.humidity")}</HeadCell>
                  <HeadCell>{t("detail.wind")}</HeadCell>
                  <HeadCell>{t("detail.gusts")}</HeadCell>
                  <HeadCell>{t("detail.direction")}</HeadCell>
                  <HeadCell>{t("detail.cloud")}</HeadCell>
                  <HeadCell>{t("detail.visibility")}</HeadCell>
                  <HeadCell>{t("detail.uv")}</HeadCell>
                  <HeadCell>{t("detail.pressure")}</HeadCell>
                  <HeadCell>{t("detail.dewPoint")}</HeadCell>
                </HeadRow>
              </thead>
              <tbody>
                {view.hours.map((hour) => (
                  <HourTableRow key={hour.hour} kind={hour.kind}>
                    <TimeCell>{hour.time}</TimeCell>
                    <ConditionCell>
                      <ConditionIcon kind={hour.kind} />
                      {hour.condition}
                    </ConditionCell>
                    <NumberCell tone="value">
                      <Temperature band={hour.temperature.band} size="sm">
                        {hour.temperature.text}
                      </Temperature>
                    </NumberCell>
                    <NumberCell tone="value">
                      <Temperature band={hour.feelsLike.band}>{hour.feelsLike.text}</Temperature>
                    </NumberCell>
                    <NumberCell tone="value">
                      <Chance level={hour.chance.level}>{hour.chance.text}</Chance>
                    </NumberCell>
                    <NumberCell tone={hour.precipitation.tone}>
                      {hour.precipitation.text}
                    </NumberCell>
                    <NumberCell>{hour.humidity}</NumberCell>
                    <NumberCell>{hour.wind}</NumberCell>
                    <NumberCell tone={hour.gusts.tone}>{hour.gusts.text}</NumberCell>
                    <NumberCell>
                      <WindDirection degrees={hour.direction.degrees}>
                        {hour.direction.text}
                      </WindDirection>
                    </NumberCell>
                    <NumberCell>{hour.cloud}</NumberCell>
                    <NumberCell>{hour.visibility}</NumberCell>
                    <NumberCell tone={hour.uv.tone}>{hour.uv.text}</NumberCell>
                    <NumberCell>{hour.pressure}</NumberCell>
                    <NumberCell tone="value">
                      <Temperature band={hour.dewPoint.band}>{hour.dewPoint.text}</Temperature>
                    </NumberCell>
                  </HourTableRow>
                ))}
              </tbody>
            </HourTable>
          </HourTableScroll>
        </HourlyPanel>
      </DetailBody>
    </DetailPanel>
  );
}
