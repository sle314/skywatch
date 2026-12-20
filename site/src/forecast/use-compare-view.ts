import { type ChangeEvent, useState } from "react";
import type { ListCity } from "@/cities/list-validation";
import {
  type CityDayText,
  cityDayView,
  compareViewView,
  daysShown,
} from "@/forecast/compare-view.helpers";
import { useForecast } from "@/weather/use-forecast";

export function useCompareView(
  cities: ListCity[],
  dates: string[],
  chosen: string | null,
  onSelectDate: (date: string) => void,
  onClearDays: () => void,
) {
  // "Choose days" shows the pickers before any place has a day.
  const [choosing, setChoosing] = useState(false);
  const day = compareViewView(dates, chosen);
  return {
    ...day,
    empty: cities.length === 0,
    showDays: daysShown(cities, choosing),
    chooseDays: () => setChoosing(true),
    sameDay: () => {
      setChoosing(false);
      onClearDays();
    },
    goPrevious: () => day.previous && onSelectDate(day.previous),
    goNext: () => day.next && onSelectDate(day.next),
  };
}

export function useCityDay(
  city: ListCity,
  date: string,
  showDays: boolean,
  onDayChange: (id: string, day: number) => void,
  t: CityDayText,
) {
  const forecast = useForecast(city);
  return {
    ...cityDayView(forecast, city, date, showDays, t),
    retry: forecast.retry,
    changeDay: (event: ChangeEvent<HTMLSelectElement>) =>
      onDayChange(city.id, Number(event.target.value)),
  };
}
