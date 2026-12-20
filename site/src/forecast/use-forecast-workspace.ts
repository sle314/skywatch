import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { use, useState, useSyncExternalStore } from "react";
import { browser } from "react-dom";
import { citiesStore } from "@/cities/cities-store";
import { addCity, type ListCity, removeCity, type SavedCityList } from "@/cities/city-lists";
import {
  loadedTrip,
  steppedTrip,
  tripStart,
  tripWithCities,
  tripWithDay,
  tripWithoutDays,
  type WorkingTrip,
} from "@/cities/working-trip";
import { compareViewView } from "@/forecast/compare-view.helpers";
import {
  askedDate,
  DEFAULT_DAYS,
  dateOnLoad,
  dateToKeep,
  type ForecastView,
  forecastDates,
  type HeadingText,
  leastDays,
  raisedDays,
  selectedCity,
  workspaceHeading,
} from "@/forecast/forecast-workspace.helpers";
import { daysFrom } from "@/i18n/format";
import { sliderValue } from "@/shared/slider-value";
import { useClock } from "@/shared/use-clock";
import type { City } from "@/weather/types";

export function useForecastWorkspace(view: ForecastView, t: HeadingText) {
  // The cities live in this browser's storage, so the server only renders the fallback.
  use(browser("Cities are kept in this browser's storage."));
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const trip = useSyncExternalStore(
    citiesStore.subscribe,
    citiesStore.getSnapshot,
    citiesStore.getServerSnapshot,
  );
  const { cities } = trip;
  const compare = view === "compare";
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const today = useClock("day");
  const param = searchParams.get("date");
  const date = askedDate(view, param, trip);

  // A date asked for (a link, the trip's first day) raises the Days setting to reach it, once
  // per date, so the setting can still be lowered afterwards.
  const [reached, setReached] = useState<string | null>(null);
  if (date !== reached) {
    setReached(date);
    setDays(raisedDays(days, today, date));
  }

  const goTo = (picked: string | null) =>
    router.replace(picked ? `${pathname}?date=${picked}` : pathname, { scroll: false });
  const dates = daysFrom(today, days);
  const shown = compareViewView(dates, date).current;
  const tripView = { shown, compare };
  const keepTrip = (next: WorkingTrip) => {
    citiesStore.set(next);
    const kept = dateToKeep(view, param, trip, next, shown);
    if (kept) goTo(kept);
  };
  const keepCities = (next: ListCity[]) => keepTrip(tripWithCities(trip, next, tripView));

  const city = selectedCity(cities, selectedId);
  const panel = {
    cities,
    start: tripStart(trip, tripView),
    selectedId: city?.id ?? null,
    onSelect: (picked: City) => setSelectedId(picked.id),
    onAdd: (added: City) => {
      keepCities(addCity<ListCity>(cities, added));
      setSelectedId(added.id);
    },
    onRemove: (id: string) => keepCities(removeCity(cities, id)),
    onReorder: keepCities,
    onLoad: (list: SavedCityList) => {
      const loaded = loadedTrip(list, forecastDates(today));
      citiesStore.set(loaded);
      const start = dateOnLoad(view, loaded);
      if (start === null) return;
      // Raised here too: loading the same list again leaves the address, and so `reached`, as it was.
      setDays(raisedDays(days, today, start));
      goTo(start);
    },
  };

  return {
    panel,
    heading: workspaceHeading(view, cities, city, t),
    compare,
    city,
    days,
    dates,
    changeDays: (value: number | readonly number[]) =>
      setDays(Math.max(leastDays(view, today, trip), sliderValue(value, DEFAULT_DAYS))),
    date,
    selectDate: (picked: string | null) => {
      // Stepping the comparison moves a trip with days along with it.
      if (compare && picked) citiesStore.set(steppedTrip(trip, picked));
      goTo(picked);
    },
    setCityDay: (id: string, day: number) => keepTrip(tripWithDay(trip, id, day, shown)),
    clearDays: () => keepTrip(tripWithoutDays(trip)),
  };
}
