import type { Loaded } from "@/shared/loaded.helpers";
import { useLoaded } from "@/shared/use-loaded";
import { FRESH_MS, loadForecast } from "@/weather/forecast-store";
import type { City, PlaceForecast } from "@/weather/types";

export type ForecastState = Loaded<PlaceForecast, "unavailable">;

/** A place's forecast, refreshed while it stays on screen. */
export function useForecast(city: City | null): ForecastState & { retry: () => void } {
  return useLoaded<PlaceForecast, "unavailable">(
    city?.id ?? null,
    async (signal) => {
      const result = city ? await loadForecast(city, { signal }) : null;
      return result?.ok ? result : { ok: false, error: "unavailable" };
    },
    { refreshMs: FRESH_MS },
  );
}
