import type { Translate } from "@/i18n";
import { type ConditionName, conditionName } from "@/weather/conditions";

export type PeriodName = "morning" | "midday" | "afternoon" | "evening" | "night";

const PERIOD_NAMES: Record<number, PeriodName> = {
  6: "morning",
  10: "midday",
  14: "afternoon",
  18: "evening",
  22: "night",
};

/** The name of the period a key hour stands for; hours between belong to the one before. */
export function periodName(hour: number): PeriodName {
  const start = [22, 18, 14, 10].find((from) => hour >= from) ?? 6;
  return PERIOD_NAMES[start] ?? "morning";
}

export type ConditionText = Translate<`conditions.${ConditionName}` | "conditions.unknown">;

export function conditionText(code: number, t: ConditionText): string {
  const name = conditionName(code);
  return name ? t(`conditions.${name}`) : t("conditions.unknown", { code });
}
