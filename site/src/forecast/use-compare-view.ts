import { cityDayView, compareViewView } from "@/forecast/compare-view.helpers";
import { daysFrom } from "@/i18n/format";
import { useClock } from "@/shared/use-clock";
import type { City } from "@/weather/types";
import { useForecast } from "@/weather/use-forecast";

export function useCompareView(
  cities: City[],
  days: number,
  chosen: string | null,
  onSelectDate: (date: string) => void,
) {
  const today = useClock("day");
  const day = compareViewView(daysFrom(today, days), chosen);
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
