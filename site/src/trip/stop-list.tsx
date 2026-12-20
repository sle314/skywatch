import { useTranslations } from "next-intl";
import type { CityListDraft } from "@/cities/city-lists";
import type { TownsSource } from "@/routing/types";
import { Button } from "@/shared/ui/button";
import { SaveRouteList } from "@/trip/save-route-list";
import {
  ListError,
  ListSpinner,
  StopCondition,
  StopCountry,
  StopDay,
  StopItem,
  StopKm,
  StopName,
  StopNight,
  StopNote,
  StopPlace,
  Stops,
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
import type { stopRows, TOWNS_CREDITS } from "@/trip/trip-workspace.helpers";
import { Chance, ConditionIcon, Temperature } from "@/weather/weather-marks";

/** The places along the chosen route, each with its arrival time and the weather then, or the
 * places alone for a trip without a departure. */
export function StopList({
  shown,
  loading,
  failed,
  retryable,
  retry,
  summary,
  rows,
  timed,
  timesIn,
  drivingNote,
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
  rows: ReturnType<typeof stopRows>;
  timed: boolean;
  timesIn: string;
  /** How the arrival times were worked out: without stops, or the hours driven each day. */
  drivingNote: string;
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
    <StopsSection>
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
      <Stops label={t("stops")}>
        {rows.map((row) => (
          <StopItem key={row.id} chosen={row.chosen} timed={timed}>
            {row.day && <StopDay>{row.day}</StopDay>}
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
            {row.night && <StopNight timed={timed}>{row.night}</StopNight>}
          </StopItem>
        ))}
      </Stops>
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
