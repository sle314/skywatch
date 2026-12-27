import { useTranslations } from "next-intl";
import type { RefCallback } from "react";
import type { TripDay } from "@/trip/days/trip-days.helpers";
import { SleepElsewhere } from "@/trip/nights/sleep-elsewhere";
import type { SleepElsewhereActions } from "@/trip/nights/use-sleep-elsewhere";
import {
  Detail,
  DetailList,
  DetailsToggle,
  NightButton,
  StopCondition,
  StopCountry,
  StopDayKm,
  StopDetails,
  StopHighlight,
  StopHighlightHint,
  StopItem,
  StopNote,
  StopPlace,
  StopRowDate,
  StopTime,
  StopTimes,
  StopWeather,
  StopZoneHint,
  TownButton,
  WeatherFigure,
} from "@/trip/stops/stop-row.style";
import { useStopRow } from "@/trip/stops/use-stop-row";
import { Chance, ConditionIcon, Temperature } from "@/weather/weather-marks";

/** A stop: its time, place and weather at a glance, the rest (km, height, chance of rain, wind,
 * the weather watched for in words) in details it opens in place. */
export function StopRow({
  row,
  timed,
  openTown,
  toggleNight,
  moonRef,
  sleepElsewhere,
}: {
  row: TripDay["rows"][number];
  timed: boolean;
  openTown: (index: number, opener: HTMLElement) => void;
  toggleNight: (index: number) => void;
  moonRef: (stop: string) => RefCallback<HTMLButtonElement>;
  sleepElsewhere: SleepElsewhereActions | null;
}) {
  const t = useTranslations("trip");
  const { open, toggle, detailsId } = useStopRow();
  const hint = row.highlight && (
    <StopHighlightHint lead={t("highlightLead")}>{row.highlight.text}</StopHighlightHint>
  );
  return (
    <StopItem
      chosen={row.chosen}
      timed={timed}
      highlighted={row.highlighted}
      heading={row.heading && <StopRowDate>{row.heading}</StopRowDate>}
      toggle={
        <DetailsToggle
          label={t("rowDetails", { place: row.name })}
          open={open}
          controls={detailsId}
          onClick={toggle}
        />
      }
      details={
        <StopDetails id={detailsId} open={open} timed={timed}>
          <DetailList>
            <Detail term={t("detailsDistance")}>{row.km}</Detail>
            {row.altitude && <Detail term={t("detailsAltitude")}>{row.altitude}</Detail>}
            {row.weather?.chance && (
              <Detail term={t("detailsChance")}>
                <Chance level={row.weather.chance.level}>{row.weather.chance.text}</Chance>
              </Detail>
            )}
            {row.weather && <Detail term={t("detailsWind")}>{row.weather.wind}</Detail>}
          </DetailList>
          {row.highlight && <StopHighlight>{row.highlight.text}</StopHighlight>}
        </StopDetails>
      }
    >
      {row.time && (
        <StopTimes>
          <StopTime>{row.time}</StopTime>
          {row.otherZone && (
            <StopZoneHint label={row.otherZone.text}>{row.otherZone.short}</StopZoneHint>
          )}
        </StopTimes>
      )}
      <StopPlace>
        <TownButton label={row.townLabel} onOpen={(button) => openTown(row.index, button)}>
          {row.name}
        </TownButton>
        <StopCountry>{row.country}</StopCountry>
        {row.dayKm && <StopDayKm>{row.dayKm}</StopDayKm>}
        {row.night && (
          <NightButton
            ref={moonRef(row.id)}
            label={row.night.label}
            pressed={row.night.pressed}
            disabled={row.night.disabled}
            onClick={() => toggleNight(row.index)}
          >
            {row.night.text}
          </NightButton>
        )}
        {row.night?.canSleepElsewhere && sleepElsewhere && (
          <SleepElsewhere
            index={row.index}
            label={row.night.sleepElsewhereLabel}
            actions={sleepElsewhere}
          />
        )}
      </StopPlace>
      {row.weather ? (
        <StopWeather>
          <ConditionIcon kind={row.weather.kind} />
          <StopCondition>{row.weather.condition}</StopCondition>
          <Temperature band={row.weather.temperature.band} size="sm">
            {row.weather.temperature.text}
          </Temperature>
          {row.weather.rain && <WeatherFigure>{row.weather.rain}</WeatherFigure>}
          {hint}
        </StopWeather>
      ) : (
        hint && <StopWeather>{hint}</StopWeather>
      )}
      {row.note && <StopNote>{row.note}</StopNote>}
    </StopItem>
  );
}
