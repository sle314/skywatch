import type { Loaded } from "@/shared/loaded.helpers";
import { useLoaded } from "@/shared/use-loaded";
import { loadForecast } from "@/weather/forecast-store";
import { FRESH_MS } from "@/weather/shared-request";
import type { CardForecast, City, PlaceForecast } from "@/weather/types";

export type ForecastState = Loaded<PlaceForecast, "unavailable">;

export type CardForecastState = Loaded<CardForecast, "unavailable">;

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

/** A compared place's whole forecast, refreshed while it stays on screen; nothing is asked unless
 * `asked`, as when the page already holds what its cards show. */
export function useRowForecast(
  city: City,
  asked: boolean,
): CardForecastState & { retry: () => void } {
  return useLoaded<CardForecast, "unavailable">(
    asked ? city.id : null,
    async (signal) => {
      const result = await loadForecast(city, { signal });
      return result.ok ? result : { ok: false, error: "unavailable" };
    },
    { refreshMs: FRESH_MS },
  );
}
