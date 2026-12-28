import { type RefCallback, type RefObject, useEffect, useRef, useState } from "react";
import type { Route } from "@/routing/types";
import type { TripNight } from "@/trip/address/trip-url";
import type { PlannedStops } from "@/trip/days/day-ends";
import { chosenStep } from "@/trip/nights/night-focus.helpers";
import { stopRowId } from "@/trip/stops/stop-rows.helpers";
import { standsForNight } from "@/trip/stops/stops";
import type { City } from "@/weather/types";

/** A night chosen elsewhere that focus follows: to the moon of the stop that ends a day at
 * `place` once the nights differ from `nights` (and, with `route` set, once a route other than
 * that one is shown, the night needing a new search; `away` once that route went). */
interface ChosenWait {
  place: City;
  nights: TripNight[];
  route: Route | null;
  away: boolean;
}

/** Where focus goes from a control that goes away with the night it drops: once the trip has
 * fewer nights, onto the moon of the stop the night was at while that stop is still listed, else
 * into the search for another night. A night chosen from a dialog takes focus to the moon of the
 * stop that holds it, else the search, as the button that opened the dialog may be gone; when its
 * new search fails, to the `routes` section saying so, and back on the old route (Back), to the
 * search. */
export function useNightFocus(
  nights: TripNight[],
  placed: Pick<PlannedStops, "stops" | "nights"> | null,
  route: Route | null,
  routes: { failed: boolean; section: RefObject<HTMLElement | null> },
) {
  const moons = useRef(new Map<string, HTMLButtonElement>());
  const search = useRef<HTMLInputElement>(null);
  const [waiting, setWaiting] = useState<{ row: string | null; nights: number } | null>(null);
  const [chosen, setChosen] = useState<ChosenWait | null>(null);
  useEffect(() => {
    if (waiting === null || nights.length === waiting.nights) return;
    if (nights.length < waiting.nights) {
      const moon = waiting.row === null ? undefined : moons.current.get(waiting.row);
      (moon ?? search.current)?.focus();
    }
    setWaiting(null);
  }, [waiting, nights]);
  const routesFailed = routes.failed;
  const routesSection = routes.section;
  useEffect(() => {
    if (chosen === null) return;
    const step = chosenStep(chosen, { nights, route, placed: placed !== null, routesFailed });
    if (step === "wait") return;
    if (step === "away") {
      if (!chosen.away) setChosen({ ...chosen, away: true });
      return;
    }
    setChosen(null);
    if (step === "routes") {
      routesSection.current?.focus();
      return;
    }
    const stop =
      step === "night" && placed
        ? placed.nights
            .map((index) => placed.stops[index])
            .find((night) => night !== undefined && standsForNight(night, chosen.place))
        : undefined;
    const moon = stop ? moons.current.get(stopRowId(stop)) : undefined;
    (moon ?? search.current ?? routesSection.current)?.focus();
  }, [chosen, nights, placed, route, routesFailed, routesSection]);

  return {
    moonRef:
      (row: string): RefCallback<HTMLButtonElement> =>
      (button) => {
        if (!button) return;
        moons.current.set(row, button);
        // A night's stop also opens the next day, under the same id: drop only this one.
        return () => {
          if (moons.current.get(row) === button) moons.current.delete(row);
        };
      },
    searchRef: search,
    /** Moves focus once the nights drop, to the moon on stop row `row` (null: the search). */
    focusAfter: (row: string | null) => setWaiting({ row, nights: nights.length }),
    /** Moves focus to the moon of the stop that ends a day at `place` once the nights change,
     * after the route is searched again when `newRoute`. */
    focusChosen: (place: City, newRoute: boolean) =>
      setChosen({ place, nights, route: newRoute ? route : null, away: false }),
  };
}
