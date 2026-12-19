import type { Translate } from "@/i18n";
import { hourOfDay, shortDate, shortWeekday } from "@/i18n/format";
import {
  conditionKind,
  precipitationLevel,
  temperatureBand,
  weatherTags,
} from "@/weather/conditions";
import { type ConditionText, conditionText, type PeriodName, periodName } from "@/weather/describe";
import { PERIOD_HOURS } from "@/weather/open-meteo.helpers";
import type { DayForecast } from "@/weather/types";

export type DayCardText = ConditionText &
  Translate<"day.degrees" | "day.percent" | "day.speed" | `day.${PeriodName}`>;

/** The day's lowest and highest temperatures, coloured. */
export function temperatureRange(temperatures: number[], t: Translate<"day.degrees">) {
  const min = Math.min(...temperatures);
  const max = Math.max(...temperatures);
  return {
    min: { text: t("day.degrees", { value: min }), band: temperatureBand(min) },
    max: { text: t("day.degrees", { value: max }), band: temperatureBand(max) },
  };
}

export function dayCardView(day: DayForecast, t: DayCardText) {
  const shown = day.periods.length ? day.periods : day.hours;
  return {
    weekday: shortWeekday(day.date),
    date: shortDate(day.date),
    tags: weatherTags(day.periods.map((period) => period.code)),
    ...temperatureRange(
      shown.map((hour) => hour.temperature),
      t,
    ),
    periods: day.periods.map((period) => ({
      hour: period.hour,
      name: t(`day.${periodName(period.hour)}`),
      time: hourOfDay(period.hour),
      kind: conditionKind(period.code),
      condition: conditionText(period.code, t),
      temperature: {
        text: t("day.degrees", { value: period.temperature }),
        band: temperatureBand(period.temperature),
      },
      chance: {
        text: t("day.percent", { value: period.precipitationProbability }),
        level: precipitationLevel(period.precipitationProbability),
      },
      wind: t("day.speed", { value: period.windSpeed }),
      humidity: t("day.percent", { value: period.humidity }),
    })),
    /** Keys for the empty cells that keep five columns when the forecast lacks a period. */
    missing: PERIOD_HOURS.slice(day.periods.length).map((hour) => `missing-${hour}`),
  };
}
