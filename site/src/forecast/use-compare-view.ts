import { type ChangeEvent, useState } from "react";
import type { ListCity } from "@/cities/list-validation";
import { compareLayoutStore } from "@/forecast/compare-layout-store";
import {
  type CityDayText,
  cityDayView,
  compareOpening,
  compareViewView,
  daysShown,
} from "@/forecast/compare-view.helpers";
import { useTownOpener } from "@/forecast/use-town-dialog";
import { useStore } from "@/shared/use-store";
import type { CardDates } from "@/weather/open-meteo.helpers";
import { useRowForecast } from "@/weather/use-forecast";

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
  const town = useTownOpener();
  const layout = useStore(compareLayoutStore);
  return {
    ...day,
    town,
    compact: layout === "compact",
    toggleCompact: () => compareLayoutStore.set(layout === "compact" ? "full" : "compact"),
    openTown: (city: ListCity, day: string | null, opener: HTMLElement) =>
      town.show(compareOpening(city, { date: null, reach: day }, opener)),
    openDay: (city: ListCity, day: string, opener: HTMLElement) =>
      town.show(compareOpening(city, { date: day, reach: day }, opener)),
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
  onOpenTown: (city: ListCity, day: string | null, opener: HTMLElement) => void,
  onOpenDay: (city: ListCity, day: string, opener: HTMLElement) => void,
  t: CityDayText,
  cardDates?: CardDates,
) {
  const forecast = useRowForecast(city, cardDates);
  const view = cityDayView(forecast, city, date, showDays, t);
  return {
    ...view,
    openTown: (opener: HTMLElement) => onOpenTown(city, view.day?.date ?? null, opener),
    openDay: (opener: HTMLElement) => view.day && onOpenDay(city, view.day.date, opener),
    retry: forecast.retry,
    changeDay: (event: ChangeEvent<HTMLSelectElement>) =>
      onDayChange(city.id, Number(event.target.value)),
  };
}
