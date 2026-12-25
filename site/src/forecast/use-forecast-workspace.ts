import { usePathname, useSearchParams } from "next/navigation";
import { use, useState, useSyncExternalStore } from "react";
import { browser } from "react-dom";
import { citiesStore } from "@/cities/cities-store";
import { addCity, removeCity } from "@/cities/city-lists";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import {
  steppedTrip,
  tripSavedAs,
  tripStart,
  tripWithCities,
  tripWithDay,
  tripWithoutDays,
  type WorkingTrip,
} from "@/cities/working-trip";
import { compareViewView } from "@/forecast/compare-view.helpers";
import { daysStore } from "@/forecast/days-store";
import {
  askedDate,
  DEFAULT_DAYS,
  dateToKeep,
  type ForecastQuery,
  type ForecastView,
  forecastHref,
  forecastQuery,
  type HeadingText,
  leastDays,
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
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const trip = useSyncExternalStore(
    citiesStore.subscribe,
    citiesStore.getSnapshot,
    citiesStore.getServerSnapshot,
  );
  const { cities } = trip;
  const compare = view === "compare";
  const query = forecastQuery(searchParams);
  const chosenDays = useSyncExternalStore(
    daysStore.subscribe,
    daysStore.getSnapshot,
    daysStore.getServerSnapshot,
  );
  // The days a link asks for win over this browser's choice; days raised to reach a far date
  // are held for this visit only.
  const [heldDays, setHeldDays] = useState(0);
  const days = Math.max(query.days ?? chosenDays, heldDays);
  const today = useClock("day");
  const date = askedDate(view, query.date, trip);

  const least = leastDays(view, today, trip, date);
  const shownDays = Math.max(days, least);

  // A change made here keeps the days shown, so stepping back from a far date asked for doesn't
  // shrink them as that date stops holding them up.
  const holdDays = () => setHeldDays(shownDays);
  // Built on the address as it is now, not as last rendered, so two changes in a row both stay.
  const navigate = (changes: Partial<ForecastQuery>) => {
    holdDays();
    const current = forecastQuery(new URLSearchParams(window.location.search));
    window.history.replaceState(null, "", forecastHref(pathname, { ...current, ...changes }));
  };
  const setTrip = (next: WorkingTrip) => {
    holdDays();
    citiesStore.set(next);
  };
  const dates = daysFrom(today, shownDays);
  const shown = compareViewView(dates, date).current;
  const tripView = { shown, compare };
  const keepTrip = (next: WorkingTrip, changes: Partial<ForecastQuery> = {}) => {
    setTrip(next);
    const kept = dateToKeep(view, query.date, trip, next, shown);
    const update = kept ? { date: kept, ...changes } : changes;
    if (Object.keys(update).length > 0) navigate(update);
  };
  const keepCities = (next: ListCity[], changes?: Partial<ForecastQuery>) =>
    keepTrip(tripWithCities(trip, next, tripView), changes);

  const city = selectedCity(cities, query.city);
  const panel = {
    cities,
    start: tripStart(trip, tripView),
    selectedId: city?.id ?? null,
    onSelect: (picked: City) => navigate({ city: picked.id }),
    onAdd: (added: City) => keepCities(addCity<ListCity>(cities, added), { city: added.id }),
    onRemove: (id: string) => keepCities(removeCity(cities, id)),
    onReorder: (next: ListCity[]) => keepCities(next),
    trip,
    // Read when the answer lands, up to seconds later: this or another tab may have changed the
    // cities meanwhile, and only a trip that is still the saved list is tied to it.
    onSaved: (saved: SavedCityList, sentStart?: string) => {
      const next = tripSavedAs(citiesStore.getSnapshot(), saved, sentStart);
      if (next) citiesStore.set(next);
    },
  };

  return {
    panel,
    heading: workspaceHeading(view, cities, city, t),
    compare,
    city,
    days: shownDays,
    dates,
    changeDays: (value: number | readonly number[]) => {
      const picked = sliderValue(value, DEFAULT_DAYS);
      daysStore.set(picked);
      navigate({ days: picked });
      setHeldDays(0);
    },
    shared: forecastHref("", query),
    date,
    selectDate: (picked: string | null) => {
      // Stepping the comparison moves a trip with days along with it.
      if (compare && picked) setTrip(steppedTrip(trip, picked));
      navigate({ date: picked });
    },
    setCityDay: (id: string, day: number) => keepTrip(tripWithDay(trip, id, day, shown)),
    clearDays: () => keepTrip(tripWithoutDays(trip)),
  };
}
