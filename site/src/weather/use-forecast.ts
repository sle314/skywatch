import type { Loaded } from "@/shared/loaded.helpers";
import { useLoaded } from "@/shared/use-loaded";
import { datesKey, loadCardForecast, loadForecast } from "@/weather/forecast-store";
import type { CardDates } from "@/weather/open-meteo.helpers";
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

/** A compared place's forecast, refreshed while it stays on screen: only what its day cards show
 * over `dates` when given, else its whole forecast. */
export function useRowForecast(
  city: City,
  dates: CardDates | undefined,
): CardForecastState & { retry: () => void } {
  return useLoaded<CardForecast, "unavailable">(
    dates ? `${city.id}@${datesKey(dates)}` : city.id,
    async (signal) => {
      const result = dates
        ? await loadCardForecast(city, dates, { signal })
        : await loadForecast(city, { signal });
      return result.ok ? result : { ok: false, error: "unavailable" };
    },
    { refreshMs: FRESH_MS },
  );
}
