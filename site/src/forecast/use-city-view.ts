import { cityViewView } from "@/forecast/city-view.helpers";
import type { Translate } from "@/i18n";
import type { City } from "@/weather/types";
import { useForecast } from "@/weather/use-forecast";

export function useCityView(
  city: City | null,
  days: number,
  date: string | null,
  t: Translate<"forecast.openDay">,
) {
  const forecast = useForecast(city);
  return { ...cityViewView(forecast, days, date, t), retry: forecast.retry };
}
