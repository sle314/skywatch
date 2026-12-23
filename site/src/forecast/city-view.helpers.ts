import type { Translate } from "@/i18n";
import { mediumDay } from "@/i18n/format";
import type { ForecastState } from "@/weather/use-forecast";

/** Placeholder cards shown while loading, at most this many. */
const PLACEHOLDERS = 6;

/** An hour picked out in the place's own time, such as when a trip gets there. */
export type HourMark = {
  /** The place's calendar day, e.g. "2026-12-19". */
  date: string;
  hour: number;
  /** Ready to show in full, e.g. "Arrive 10:40 (09:40 local)": on the hour, and in the day
   * card's name. */
  label: string;
  /** Short enough for a day card's header, in one clock, e.g. "Arrive 10:40", or "Arrive 09:40
   * local" when the place's clock reads otherwise. */
  tag: string;
};

export function cityViewView(
  state: ForecastState,
  days: number,
  date: string | null,
  t: Translate<"forecast.openDay" | "forecast.openDayMarked">,
  marks: HourMark[] = [],
) {
  const shown = state.status === "done" ? state.value.days.slice(0, days) : [];
  const detail = shown.find((day) => day.date === date) ?? null;
  const marksOn = (day: string) => marks.filter((mark) => mark.date === day);
  return {
    loading: state.status === "loading",
    failed: state.status === "failed",
    placeholders: Array.from({ length: Math.min(days, PLACEHOLDERS) }, (_, index) => index),
    empty: state.status === "done" && shown.length === 0,
    detail,
    detailMarks: detail ? marksOn(detail.date) : [],
    cards:
      shown.length > 0 && !detail
        ? shown.map((day) => {
            const dayMarks = marksOn(day.date);
            const labels = dayMarks.map((mark) => mark.label);
            return {
              day,
              marks: dayMarks.map((mark) => mark.tag),
              label: labels.length
                ? t("forecast.openDayMarked", {
                    day: mediumDay(day.date),
                    marks: labels.join(", "),
                  })
                : t("forecast.openDay", { day: mediumDay(day.date) }),
            };
          })
        : null,
  };
}
