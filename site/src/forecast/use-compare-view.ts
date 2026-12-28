import { type ChangeEvent, useState } from "react";
import type { ListCity } from "@/cities/list-validation";
import { compareLayoutStore } from "@/forecast/compare-layout-store";
import {
  type CityDayText,
  type CompareRoute,
  cityDayView,
  compareOpening,
  compareViewView,
  daysShown,
} from "@/forecast/compare-view.helpers";
import { useTownOpener } from "@/forecast/use-town-dialog";
import { useStore } from "@/shared/use-store";
import { useRowForecast } from "@/weather/use-forecast";

export function useCompareView(
  cities: ListCity[],
  dates: string[],
  chosen: string | null,
  onSelectDate: (date: string) => void,
  onClearDays: () => void,
  route?: CompareRoute,
) {
  // "Choose days" shows the pickers before any place has a day; a route holds it itself.
  const [choosingHere, setChoosingHere] = useState(false);
  const choosing = route?.choosing ?? choosingHere;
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
    // A trip of one day, or none, leaves only Day 1 to choose.
    canChooseDays: route === undefined || route.lastDay > 0,
    chooseDays: () => (route ? route.onChooseDays() : setChoosingHere(true)),
    sameDay: () => {
      setChoosingHere(false);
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
  route?: CompareRoute,
) {
  const own = useRowForecast(city, route === undefined);
  const forecast = route ? route.forecastOf(city.id) : own;
  const view = cityDayView(forecast, city, date, showDays, t, route);
  return {
    ...view,
    openTown: (opener: HTMLElement) => onOpenTown(city, view.day?.date ?? null, opener),
    openDay: (opener: HTMLElement) => view.day && onOpenDay(city, view.day.date, opener),
    retry: own.retry,
    changeDay: (event: ChangeEvent<HTMLSelectElement>) =>
      onDayChange(city.id, Number(event.target.value)),
  };
}
