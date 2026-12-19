import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { use, useState } from "react";
import { browser } from "react-dom";
import { addCity, loadCities, removeCity, saveCities } from "@/cities/city-lists";
import {
  DEFAULT_DAYS,
  type ForecastView,
  type HeadingText,
  selectedCity,
  workspaceHeading,
} from "@/forecast/forecast-workspace.helpers";
import { pageStorage } from "@/shared/page-storage";
import { sliderValue } from "@/shared/slider-value";
import type { City } from "@/weather/types";

export function useForecastWorkspace(view: ForecastView, t: HeadingText) {
  // The cities live in this browser's storage, so the server only renders the fallback.
  use(browser("Cities are kept in this browser's storage."));
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [cities, setCities] = useState<City[]>(() => {
    const storage = pageStorage();
    return storage ? loadCities(storage) : [];
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [days, setDays] = useState(DEFAULT_DAYS);

  const keep = (next: City[]) => {
    setCities(next);
    try {
      saveCities(localStorage, next);
    } catch (error) {
      console.warn("cities_save_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const city = selectedCity(cities, selectedId);
  const panel = {
    cities,
    selectedId: city?.id ?? null,
    onSelect: (picked: City) => setSelectedId(picked.id),
    onAdd: (added: City) => {
      keep(addCity(cities, added));
      setSelectedId(added.id);
    },
    onRemove: (id: string) => keep(removeCity(cities, id)),
    onReorder: keep,
    onLoad: keep,
  };

  return {
    panel,
    heading: workspaceHeading(view, cities, city, t),
    compare: view === "compare",
    city,
    days,
    changeDays: (value: number | readonly number[]) => setDays(sliderValue(value, DEFAULT_DAYS)),
    date: searchParams.get("date"),
    selectDate: (date: string | null) =>
      router.replace(date ? `${pathname}?date=${date}` : pathname, { scroll: false }),
  };
}
