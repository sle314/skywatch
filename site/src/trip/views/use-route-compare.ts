import { useState } from "react";
import { type CityListDraft, clearDays, setCityDay } from "@/cities/city-lists";
import { placesStamp } from "@/cities/working-trip";
import { daysFrom } from "@/i18n/format";
import { type RouteCompare, routeCompareStart } from "@/trip/views/route-compare.helpers";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";

/** The Compare tab's comparison of the route's towns (`draft`, as Save as city list would keep
 * them), held here rather than in the tab so a day stepped to or chosen outlives a tab switch,
 * and started afresh once the towns, their days or the first day change. Null while the towns
 * load. */
export function useRouteCompare(draft: CityListDraft | null, now: Date) {
  const [held, setHeld] = useState<RouteCompare | null>(null);
  const dates = daysFrom(now, MAX_FORECAST_DAYS);
  let current = held;
  if (draft && placesStamp(draft) !== held?.stamp) {
    current = routeCompareStart(draft, dates);
    setHeld(current);
  }
  if (!draft || !current) return null;
  return {
    cities: current.cities,
    dates,
    date: current.date,
    onSelectDate: (date: string) => setHeld((last) => last && { ...last, date }),
    onDayChange: (id: string, day: number) =>
      setHeld((last) => last && { ...last, cities: setCityDay(last.cities, id, day) }),
    onClearDays: () => setHeld((last) => last && { ...last, cities: clearDays(last.cities) }),
  };
}
