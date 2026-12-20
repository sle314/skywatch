import { useTranslations } from "next-intl";
import type { CityListDraft } from "@/cities/city-lists";
import type { TownsSource } from "@/routing/types";
import { Button } from "@/shared/ui/button";
import { DayHours } from "@/trip/day-hours";
import { SaveRouteList } from "@/trip/save-route-list";
import {
  DayFact,
  DayFacts,
  DayHeader,
  DayNight,
  DayRoute,
  DaySection,
  DayTitle,
  ListError,
  ListSpinner,
  NightNote,
  NightNotes,
  StopCondition,
  StopCountry,
  StopItem,
  StopKm,
  StopName,
  StopNote,
  StopPlace,
  StopRowDate,
  Stops,
  StopsDays,
  StopsHeading,
  StopsNote,
  StopsSection,
  StopsSummary,
  StopsTitle,
  StopTime,
  StopWeather,
  TownsCredit,
  TownsSourceLink,
  WeatherFigure,
} from "@/trip/stop-list.style";
import type { TripDay } from "@/trip/trip-days.helpers";
import type { TOWNS_CREDITS } from "@/trip/trip-workspace.helpers";
import { Chance, ConditionIcon, Temperature } from "@/weather/weather-marks";

/** The places along the chosen route, a section per day of driving, each with its arrival time
 * and the weather then, or the places alone for a trip without a departure. */
export function StopList({
  shown,
  loading,
  failed,
  retryable,
  retry,
  summary,
  days,
  oneDay,
  timed,
  drive,
  changeDrive,
  timesIn,
  drivingNote,
  setAside,
  credit,
  forecastLoading,
  forecastFailed,
  retryForecast,
  list,
}: {
  shown: boolean;
  loading: boolean;
  failed: boolean;
  retryable: boolean;
  retry: () => void;
  summary: string;
  days: TripDay[];
  oneDay: boolean;
  timed: boolean;
  /** The hours driven each day, which each day's header sets. */
  drive: number[];
  changeDrive: (drive: number[]) => void;
  timesIn: string;
  /** How the arrival times were worked out: without stops, or the hours driven each day. */
  drivingNote: string;
  /** Why a chosen night ends no day, one note each. */
  setAside: { key: string; text: string }[];
  credit: (typeof TOWNS_CREDITS)[TownsSource] | null;
  forecastLoading: boolean;
  forecastFailed: boolean;
  retryForecast: () => void;
  /** The named stops as a city list to save, once the stops are listed. */
  list: CityListDraft | null;
}) {
  const t = useTranslations("trip");
  if (!shown) return null;
  return (
    <StopsSection label={t("stops")}>
      <StopsHeading>
        <StopsTitle>{t("stops")}</StopsTitle>
        <StopsSummary>{summary}</StopsSummary>
        {list && <SaveRouteList draft={list} />}
      </StopsHeading>
      {loading && <ListSpinner label={t("findingTowns")} />}
      {failed && (
        <ListError message={t("townsFailed")}>
          {retryable && (
            <Button size="sm" variant="outline" onClick={retry}>
              {t("retry")}
            </Button>
          )}
        </ListError>
      )}
      {forecastLoading && <ListSpinner label={t("loadingForecast")} />}
      {forecastFailed && (
        <ListError message={t("forecastFailed")}>
          <Button size="sm" variant="outline" onClick={retryForecast}>
            {t("retry")}
          </Button>
        </ListError>
      )}
      {setAside[0] && (
        <NightNotes>
          {setAside.map((note) => (
            <NightNote key={note.key}>{note.text}</NightNote>
          ))}
        </NightNotes>
      )}
      <StopsDays single={oneDay}>
        {/* Day 1 keeps its key and place whether or not the trip has others, so its hours input
            keeps focus and what is typed as a write splits or joins the days. */}
        {days.map((day) => (
          <DaySection key={day.key} label={day.header.title}>
            <DayHeader slim={day.header.slim}>
              {day.header.title && <DayTitle>{day.header.title}</DayTitle>}
              {day.header.route && <DayRoute>{day.header.route}</DayRoute>}
              <DayFacts>
                <DayFact>{day.header.drive}</DayFact>
                {day.header.times && <DayFact>{day.header.times}</DayFact>}
                <DayHours field={day.header.hours} drive={drive} change={changeDrive} />
              </DayFacts>
            </DayHeader>
            <Stops label={day.label}>
              {day.rows.map((row) => (
                <StopItem key={row.id} chosen={row.chosen} timed={timed}>
                  {row.heading && <StopRowDate>{row.heading}</StopRowDate>}
                  {row.time && <StopTime>{row.time}</StopTime>}
                  <StopPlace>
                    <StopName>{row.name}</StopName>
                    <StopCountry>{row.country}</StopCountry>
                    <StopKm>{row.km}</StopKm>
                  </StopPlace>
                  {row.weather && (
                    <StopWeather>
                      <ConditionIcon kind={row.weather.kind} />
                      <StopCondition>{row.weather.condition}</StopCondition>
                      <Temperature band={row.weather.temperature.band} size="sm">
                        {row.weather.temperature.text}
                      </Temperature>
                      {row.weather.rain && <WeatherFigure>{row.weather.rain}</WeatherFigure>}
                      {row.weather.chance && (
                        <Chance level={row.weather.chance.level}>{row.weather.chance.text}</Chance>
                      )}
                      <WeatherFigure>{row.weather.wind}</WeatherFigure>
                    </StopWeather>
                  )}
                  {row.note && <StopNote>{row.note}</StopNote>}
                </StopItem>
              ))}
            </Stops>
            {day.night && <DayNight>{day.night}</DayNight>}
          </DaySection>
        ))}
      </StopsDays>
      {timed && <StopsNote>{timesIn}</StopsNote>}
      {timed && <StopsNote>{drivingNote}</StopsNote>}
      {credit && (
        <TownsCredit>
          {t.rich(credit.message, {
            link: (chunks) => <TownsSourceLink href={credit.href}>{chunks}</TownsSourceLink>,
          })}
        </TownsCredit>
      )}
    </StopsSection>
  );
}
