import type { Translate } from "@/i18n";
import {
  type ConditionName,
  conditionName,
  precipitationLevel,
  temperatureBand,
} from "@/weather/conditions";
import { PERIOD_HOURS } from "@/weather/open-meteo.helpers";

/** The names of `PERIOD_HOURS`, in their order. */
const PERIOD_NAMES = ["morning", "midday", "afternoon", "evening", "night"] as const;

export type PeriodName = (typeof PERIOD_NAMES)[number];

/** The name of the period a key hour stands for; hours between belong to the one before. */
export function periodName(hour: number): PeriodName {
  const index = PERIOD_HOURS.findLastIndex((start) => hour >= start);
  return PERIOD_NAMES[Math.max(0, index)] ?? "morning";
}

export type ConditionText = Translate<`conditions.${ConditionName}` | "conditions.unknown">;

export function conditionText(code: number, t: ConditionText): string {
  const name = conditionName(code);
  return name ? t(`conditions.${name}`) : t("conditions.unknown", { code });
}

/** A temperature's text and the band that colours it. */
export function temperatureMark(celsius: number, t: Translate<"day.degrees">) {
  return { text: t("day.degrees", { value: celsius }), band: temperatureBand(celsius) };
}

/** The lowest and highest of some temperatures, coloured. */
export function temperatureRange(temperatures: number[], t: Translate<"day.degrees">) {
  return {
    min: temperatureMark(Math.min(...temperatures), t),
    max: temperatureMark(Math.max(...temperatures), t),
  };
}

/** A chance of rain's text and how strongly it shows. */
export function chanceMark(probability: number, t: Translate<"day.percent">) {
  return { text: t("day.percent", { value: probability }), level: precipitationLevel(probability) };
}

/** A chance of rain's mark, or a dash where the forecast has none, as 0% would look dry. */
export function knownChanceMark(
  probability: number | null,
  t: Translate<"day.percent" | "day.chanceUnknown">,
) {
  if (probability === null) return { text: t("day.chanceUnknown"), level: "none" as const };
  return chanceMark(probability, t);
}

/** Rain to a tenth of a millimetre, without a trailing zero: 0, 0.4, 12. */
export const rainAmount = (millimetres: number) => Math.round(millimetres * 10) / 10;

/** "0.4 mm" */
export function rainText(millimetres: number, t: Translate<"day.millimetres">) {
  return t("day.millimetres", { value: rainAmount(millimetres) });
}
