import { useTranslations } from "next-intl";
import type { RefCallback } from "react";
import { NightButton } from "@/trip/nights/night-button";
import { SleepElsewhere } from "@/trip/nights/sleep-elsewhere";
import type { SleepElsewhereActions } from "@/trip/nights/use-sleep-elsewhere";
import type { ListedRow } from "@/trip/stops/stop-list.helpers";
import {
  Detail,
  DetailList,
  MoveBackButton,
  RowToggle,
  RowToggles,
  StopCondition,
  StopCountry,
  StopDetails,
  StopFact,
  StopItem,
  StopNote,
  StopPlace,
  StopRowDate,
  StopTime,
  StopTimes,
  StopWeather,
  StopZoneHint,
  TogglePlace,
  TownButton,
  TownDaysPanel,
  WeatherFigure,
} from "@/trip/stops/stop-row.style";
import type { OpenTown, TownAt } from "@/trip/stops/stop-rows.helpers";
import { TownDays } from "@/trip/stops/town-days";
import { useStopRow } from "@/trip/stops/use-stop-row";
import { Chance, ConditionIcon, FoundHighlight, Temperature } from "@/weather/weather-marks";

/** A stop: its time, place and weather at a glance, with the parts the visitor chose on its line,
 * the rest in details it opens in place, and its coming days opened beside. */
export function StopRow({
  row,
  timed,
  townAt,
  openTown,
  toggleNight,
  moveBack,
  moonRef,
  sleepElsewhere,
}: {
  row: ListedRow;
  timed: boolean;
  townAt: TownAt;
  openTown: OpenTown;
  toggleNight: (index: number) => void;
  moveBack: (index: number) => void;
  moonRef: (stop: string) => RefCallback<HTMLButtonElement>;
  sleepElsewhere: SleepElsewhereActions | null;
}) {
  const t = useTranslations("trip");
  const { line, details, detailsHighlight, hasDetails } = row.view;
  const { open, toggle, detailsId, daysOpen, toggleDays, daysId, daysToggle, daysToggleNow } =
    useStopRow(hasDetails);
  const hint = line.watched && (
    <FoundHighlight lead={t("highlightLead")} types={line.watched.types}>
      {line.watched.text}
    </FoundHighlight>
  );
  return (
    <StopItem
      chosen={row.chosen}
      timed={timed}
      highlighted={row.highlighted}
      heading={row.heading && <StopRowDate>{row.heading}</StopRowDate>}
      toggle={
        <RowToggles>
          <RowToggle
            ref={daysToggle}
            kind="days"
            label={t("townDaysFor", { place: row.name })}
            open={daysOpen}
            controls={daysId}
            onClick={toggleDays}
          />
          {hasDetails ? (
            <RowToggle
              kind="details"
              label={t("rowDetails", { place: row.name })}
              open={open}
              controls={detailsId}
              onClick={toggle}
            />
          ) : (
            <TogglePlace />
          )}
        </RowToggles>
      }
      days={
        <TownDaysPanel id={daysId} open={daysOpen}>
          {daysOpen && (
            <TownDays
              index={row.index}
              townAt={townAt}
              openTown={openTown}
              focusAfterRetry={daysToggleNow}
            />
          )}
        </TownDaysPanel>
      }
      details={
        hasDetails && (
          <StopDetails id={detailsId} open={open} timed={timed}>
            <DetailList>
              {details.map((detail) => (
                <Detail key={detail.field} term={detail.term}>
                  {detail.chance ? (
                    <Chance level={detail.chance.level}>{detail.chance.text}</Chance>
                  ) : (
                    detail.text
                  )}
                </Detail>
              ))}
            </DetailList>
            {detailsHighlight && (
              <FoundHighlight lead={t("highlightLead")} types={detailsHighlight.types}>
                {detailsHighlight.text}
              </FoundHighlight>
            )}
          </StopDetails>
        )
      }
    >
      {row.time && (
        <StopTimes>
          <StopTime>{row.time}</StopTime>
          {line.zoneTime && (
            <StopZoneHint label={line.zoneTime.text}>{line.zoneTime.short}</StopZoneHint>
          )}
        </StopTimes>
      )}
      <StopPlace>
        <TownButton label={row.townLabel} onOpen={(button) => openTown(row.index, button)}>
          {row.name}
        </TownButton>
        {line.country && <StopCountry>{line.country}</StopCountry>}
        {line.dayKm && <StopFact>{line.dayKm}</StopFact>}
        {line.tripKm && <StopFact>{line.tripKm}</StopFact>}
        {line.altitude && <StopFact>{line.altitude}</StopFact>}
        {row.moveBack && (
          <MoveBackButton
            label={row.moveBack.label}
            disabled={row.moveBack.disabled}
            onClick={() => moveBack(row.index)}
          />
        )}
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
          {line.condition && <StopCondition>{line.condition}</StopCondition>}
          <Temperature band={row.weather.temperature.band} size="sm">
            {row.weather.temperature.text}
          </Temperature>
          {line.rain && <WeatherFigure>{line.rain}</WeatherFigure>}
          {line.chance && <Chance level={line.chance.level}>{line.chance.text}</Chance>}
          {line.wind && <WeatherFigure>{line.wind}</WeatherFigure>}
          {hint}
        </StopWeather>
      ) : (
        hint && <StopWeather>{hint}</StopWeather>
      )}
      {row.note && <StopNote>{row.note}</StopNote>}
    </StopItem>
  );
}
