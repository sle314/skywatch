import { useEffect, useState } from "react";
import { FRESH_MS, loadForecast } from "@/weather/forecast-store";
import type { Fetched } from "@/weather/open-meteo";
import type { City, DayForecast } from "@/weather/types";

export type ForecastState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "done"; days: DayForecast[] };

type Loaded = { cityId: string; state: ForecastState };

const loadedFrom = (cityId: string, result: Fetched<DayForecast[]>): Loaded => ({
  cityId,
  state: result.ok ? { status: "done", days: result.value } : { status: "failed" },
});

/** A place's forecast, refreshed while it stays on screen. */
export function useForecast(city: City | null): ForecastState & { retry: () => void } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const cityId = city?.id;
  const latitude = city?.latitude;
  const longitude = city?.longitude;

  useEffect(() => {
    if (cityId === undefined || latitude === undefined || longitude === undefined) return;
    const place = { id: cityId, name: "", country: "", latitude, longitude };
    let live = true;
    const load = (refresh: boolean) =>
      loadForecast(place).then((result) => {
        // A failed refresh keeps showing the forecast already there.
        if (live && (result.ok || !refresh)) setLoaded(loadedFrom(cityId, result));
      });
    void load(false);
    const timer = setInterval(() => void load(true), FRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [cityId, latitude, longitude]);

  const state: ForecastState =
    loaded && loaded.cityId === cityId ? loaded.state : { status: "loading" };
  return {
    ...state,
    retry: () => {
      if (!city) return;
      setLoaded(null);
      void loadForecast(city).then((result) =>
        // Unless another city's forecast arrived meanwhile.
        setLoaded((current) => (current ? current : loadedFrom(city.id, result))),
      );
    },
  };
}
