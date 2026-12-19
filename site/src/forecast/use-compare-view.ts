import { useState } from "react";
import { cityDayView, compareViewView } from "@/forecast/compare-view.helpers";
import { daysFrom } from "@/i18n/format";
import type { City } from "@/weather/types";
import { useForecast } from "@/weather/use-forecast";

export function useCompareView(
  cities: City[],
  days: number,
  chosen: string | null,
  onSelectDate: (date: string) => void,
) {
  // Today, as of when the page opened, where the viewer is.
  const [opened] = useState(() => new Date());
  const day = compareViewView(daysFrom(opened, days), chosen);
  return {
    ...day,
    empty: cities.length === 0,
    goPrevious: () => day.previous && onSelectDate(day.previous),
    goNext: () => day.next && onSelectDate(day.next),
  };
}

export function useCityDay(city: City, date: string) {
  const forecast = useForecast(city);
  return { ...cityDayView(forecast, date), retry: forecast.retry };
}
