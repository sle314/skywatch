import type { Translate } from "@/i18n";
import { mediumDay } from "@/i18n/format";
import type { DayForecast } from "@/weather/types";
import type { ForecastState } from "@/weather/use-forecast";

/** Placeholder cards shown while loading, at most this many. */
const PLACEHOLDERS = 6;

export function cityViewView(
  state: ForecastState,
  days: number,
  date: string | null,
  t: Translate<"forecast.openDay">,
) {
  const shown = state.status === "done" ? state.value.slice(0, days) : [];
  const detail = shown.find((day) => day.date === date) ?? null;
  return {
    loading: state.status === "loading",
    failed: state.status === "failed",
    placeholders: Array.from({ length: Math.min(days, PLACEHOLDERS) }, (_, index) => index),
    empty: state.status === "done" && shown.length === 0,
    detail,
    cards:
      shown.length && !detail
        ? shown.map((day: DayForecast) => ({
            day,
            label: t("forecast.openDay", { day: mediumDay(day.date) }),
          }))
        : null,
  };
}
