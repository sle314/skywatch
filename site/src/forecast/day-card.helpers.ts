import type { Translate } from "@/i18n";
import { hourOfDay, shortDate, shortWeekday } from "@/i18n/format";
import { conditionKind, FREEZING_CODES, HAIL_CODES, weatherTags } from "@/weather/conditions";
import {
  type ConditionText,
  conditionText,
  knownChanceMark,
  type PeriodName,
  periodName,
  temperatureMark,
  temperatureRange,
} from "@/weather/describe";
import { strongWind } from "@/weather/highlights";
import { PERIOD_HOURS } from "@/weather/open-meteo.helpers";
import type { CardDay } from "@/weather/types";

export type DayCardText = ConditionText &
  Translate<
    "day.degrees" | "day.percent" | "day.chanceUnknown" | "day.speed" | `day.${PeriodName}`
  >;

const emptyCells = (hours: readonly number[]) => hours.map((hour) => `missing-${hour}`);

/** One day's card; `marks` are the ready labels of the hours picked out on it. */
export function dayCardView(day: CardDay, t: DayCardText, marks: string[] = []) {
  const shown = day.periods.length ? day.periods : day.hours;
  const codes = day.periods.map((period) => period.code);
  // Every hour, so a short burst of ice, hail or wind between the five periods still counts.
  const watched = day.hours.length ? day.hours : day.periods;
  const watchedCodes = watched.map((hour) => hour.code);
  const firstHour = day.periods[0]?.hour;
  const lastHour = day.periods.at(-1)?.hour;
  return {
    weekday: shortWeekday(day.date),
    date: shortDate(day.date),
    marks,
    marked: marks.length > 0,
    tags: {
      ...weatherTags(codes),
      // Ice and hail share rain's, drizzle's and storms' icons, and the compact card leaves wind out.
      ice: watchedCodes.some((code) => FREEZING_CODES.includes(code)),
      hail: watchedCodes.some((code) => HAIL_CODES.includes(code)),
      wind: watched.some((hour) => strongWind(hour) !== null),
    },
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
      temperature: temperatureMark(period.temperature, t),
      chance: knownChanceMark(period.precipitationProbability, t),
      wind: t("day.speed", { value: period.windSpeed }),
      humidity: t("day.percent", { value: period.humidity }),
    })),
    /** Keys for the empty cells that keep five columns, each period in its own, when the
     * forecast lacks the day's first or last periods. */
    missingBefore: emptyCells(PERIOD_HOURS.filter((hour) => hour < (firstHour ?? -1))),
    missingAfter: emptyCells(PERIOD_HOURS.filter((hour) => hour > (lastHour ?? -1))),
  };
}
