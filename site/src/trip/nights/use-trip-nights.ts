import { type RefObject, startTransition } from "react";
import type { TripNight, TripSettings } from "@/trip/address/trip-url";
import { isChosenNight } from "@/trip/days/day-ends";
import {
  chosenOnSamePass,
  nightsOnRoute,
  sleepElsewhereKind,
  sleepElsewhereTrip,
} from "@/trip/nights/sleep-elsewhere.helpers";
import {
  nightsWith,
  nightsWithout,
  searchedNight,
  stopNight,
} from "@/trip/nights/trip-nights.helpers";
import { useNightFocus } from "@/trip/nights/use-night-focus";
import type { SleepElsewhereActions } from "@/trip/nights/use-sleep-elsewhere";
import { stopRowId } from "@/trip/stops/stop-rows.helpers";
import type { useRouteStops } from "@/trip/stops/use-route-stops";
import type { City } from "@/weather/types";

interface TripNightsInput
  extends Pick<ReturnType<typeof useRouteStops>, "placed" | "route" | "viaPlaces"> {
  /** What every change is written onto, its nights as shown. */
  current: TripSettings;
  go: (next: TripSettings, how?: "replace" | "push") => void;
  showNights: (nights: TripNight[]) => void;
  /** The places being chosen differ from the address's. */
  changed: boolean;
  routesFailed: boolean;
  routesRef: RefObject<HTMLElement | null>;
}

/** The actions that choose, drop and move the trip's nights, and where focus goes after them. */
export function useTripNights({
  current,
  go,
  showNights,
  placed,
  route,
  viaPlaces,
  changed,
  routesFailed,
  routesRef,
}: TripNightsInput) {
  const { nights } = current;
  const stops = placed?.stops ?? null;
  // The stop list's controls that drop a night go with it, so focus moves on once it lands.
  const nightFocus = useNightFocus(nights, placed, route, {
    failed: routesFailed,
    section: routesRef,
  });
  const changeNights = (next: TripNight[]) =>
    startTransition(() => {
      showNights(next);
      go({ ...current, nights: next });
    });
  // A stop's button chooses its night, or drops the nights ending the day there.
  const toggleNight = (index: number) => {
    const stop = stops?.[index];
    if (!placed || !stop) return;
    changeNights(
      placed.nights.includes(index)
        ? nightsWithout(nights, placed.ends, index)
        : nightsWith(placed.ends, placed.setAside, [{ night: stopNight(stop, viaPlaces), index }]),
    );
  };
  const sleepElsewhere: SleepElsewhereActions | null =
    route && placed
      ? {
          kind: (place) => sleepElsewhereKind(route, viaPlaces, place, current.vias.length),
          dropsDraft: changed,
          confirm: (index, place) => {
            const next = sleepElsewhereTrip(current, route, viaPlaces, place, placed.ends, index);
            if (!next) return;
            nightFocus.focusChosen(place, true);
            // A new page, so Back brings the trip before it back if the new search fails.
            startTransition(() => {
              showNights(next.nights);
              go(next, "push");
            });
          },
          chooseOnRoute: (index, place) => {
            const chosenElsewhere = chosenOnSamePass(placed, route, viaPlaces, place, index);
            nightFocus.focusChosen(place, false);
            changeNights(
              nightsOnRoute(nights, route, viaPlaces, place, placed.ends, index, chosenElsewhere),
            );
          },
        }
      : null;
  const toggleListedNight = (index: number) => {
    const stop = stops?.[index];
    if (stop && placed?.nights.includes(index)) nightFocus.focusAfter(stopRowId(stop));
    toggleNight(index);
  };
  const removeSetAsideNight = (night: TripNight) => {
    nightFocus.focusAfter(null);
    changeNights(nights.filter((other) => other !== night));
  };
  const addNight = (city: City) => {
    if (placed && isChosenNight(placed, city)) return;
    changeNights([...nights, searchedNight(route, viaPlaces, city)]);
  };
  return {
    toggleNight,
    toggleListedNight,
    removeSetAsideNight,
    addNight,
    sleepElsewhere,
    moonRef: nightFocus.moonRef,
    searchRef: nightFocus.searchRef,
    focusChosen: nightFocus.focusChosen,
  };
}
