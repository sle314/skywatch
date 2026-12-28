import { useMemo, useState } from "react";
import { type CityListDraft, clearDays, setCityDay } from "@/cities/city-lists";
import { placesStamp } from "@/cities/working-trip";
import {
  compareRoute,
  type RouteCompare,
  type RouteCompareSource,
  type RouteCompareText,
  routeCompareDates,
  routeCompareForecasts,
  routeCompareStart,
} from "@/trip/views/route-compare.helpers";

/** The Compare tab's comparison of the route's towns (`draft`, as Save as city list would keep
 * them), drawn from the route's own forecast so it asks nothing more, held here rather than in the
 * tab so a day stepped to or chosen outlives a tab switch, and started afresh once the towns,
 * their days or the first day change. Null while the towns load. */
export function useRouteCompare(
  draft: CityListDraft | null,
  now: Date,
  { stops, status, hours, zones, timeZone }: RouteCompareSource,
  t: RouteCompareText,
) {
  const [held, setHeld] = useState<RouteCompare | null>(null);
  let current = held;
  if (draft && placesStamp(draft) !== held?.stamp) {
    current = routeCompareStart(draft);
    setHeld(current);
  }
  const ids = current?.ids;
  const nowMs = now.getTime();
  // Many towns' hours read through `Intl` each: once per forecast, not per row render or day
  // picked, hence the towns' ids, which a picked day leaves as they are.
  const forecasts = useMemo(
    () => routeCompareForecasts(ids ?? [], { stops, status, hours, zones, timeZone }, nowMs),
    [ids, stops, status, hours, zones, timeZone, nowMs],
  );
  if (!draft || !current) return null;
  const onChooseDays = () => setHeld((last) => last && { ...last, choosing: true });
  return {
    cities: current.cities,
    dates: routeCompareDates(draft, current, now),
    date: current.date,
    route: compareRoute(draft, forecasts, { choosing: current.choosing, onChooseDays }, now, t),
    onSelectDate: (date: string) => setHeld((last) => last && { ...last, date }),
    onDayChange: (id: string, day: number) =>
      setHeld((last) => last && { ...last, cities: setCityDay(last.cities, id, day) }),
    onClearDays: () =>
      setHeld((last) => last && { ...last, cities: clearDays(last.cities), choosing: false }),
  };
}
