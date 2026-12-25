import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
  dateHref,
  dateToKeep,
  type ForecastView,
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
  const chosenDays = useSyncExternalStore(
    daysStore.subscribe,
    daysStore.getSnapshot,
    daysStore.getServerSnapshot,
  );
  // Days raised to reach a far date are held for this visit only, never stored as the choice.
  const [heldDays, setHeldDays] = useState<number | null>(null);
  const days = heldDays ?? chosenDays;
  const today = useClock("day");
  const param = searchParams.get("date");
  const date = askedDate(view, param, trip);

  const least = leastDays(view, today, trip, date);
  const shownDays = Math.max(days, least);

  // A change made here keeps the days shown, so stepping back from a far date asked for doesn't
  // shrink them as that date stops holding them up.
  const holdDays = () => setHeldDays(shownDays > chosenDays ? shownDays : null);
  const goTo = (picked: string | null) => {
    holdDays();
    router.replace(dateHref(pathname, picked), { scroll: false });
  };
  const setTrip = (next: WorkingTrip) => {
    holdDays();
    citiesStore.set(next);
  };
  const dates = daysFrom(today, shownDays);
  const shown = compareViewView(dates, date).current;
  const tripView = { shown, compare };
  const keepTrip = (next: WorkingTrip) => {
    setTrip(next);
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
      setHeldDays(null);
      daysStore.set(sliderValue(value, DEFAULT_DAYS));
    },
    date,
    selectDate: (picked: string | null) => {
      // Stepping the comparison moves a trip with days along with it.
      if (compare && picked) setTrip(steppedTrip(trip, picked));
      goTo(picked);
    },
    setCityDay: (id: string, day: number) => keepTrip(tripWithDay(trip, id, day, shown)),
    clearDays: () => keepTrip(tripWithoutDays(trip)),
  };
}
