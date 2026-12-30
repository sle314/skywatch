import { useEffect, useMemo, useState } from "react";
import type { Translate } from "@/i18n";
import { tabStorage } from "@/shared/page-storage";
import { useStore } from "@/shared/use-store";
import { routeOpenings } from "@/trip/address/route-opening";
import { keptPlaces, loadPicked, placesQuery, savePicked } from "@/trip/address/trip-storage";
import {
  type Draft,
  draftPlaces,
  keyedPlaces,
  movedVia,
  type Places,
  placesOf,
  placeText,
  samePlaces,
  swappedPlaces,
  withoutVia,
  withVia,
  withViaReplaced,
} from "@/trip/places/trip-places.helpers";
import type { City } from "@/weather/types";

/** The places being chosen in the fields, starting from the ones `shown`: the address's trip, or
 * a kept one's places waiting for Find routes. `draft` is the places alone; `vias` keeps each
 * place to pass's key for the form's list. */
export function useTripPlaces(shown: Places, t: Translate<"trip.clear" | "trip.change">) {
  // When the places shown change (a link, a find, a kept trip's places waiting for Find routes),
  // the fields show them again; the same ones again (the view shown again) leave what was typed.
  const shownPlaces = placesOf(shown);
  // Places picked before Next dropped this page (it keeps only the last few shown) come back.
  const [keyed, setKeyed] = useState<Draft>(() =>
    keyedPlaces(keptPlaces(loadPicked(tabStorage()), shownPlaces) ?? shownPlaces, 1),
  );
  const draft = useMemo(() => draftPlaces(keyed), [keyed]);
  const [followed, setFollowed] = useState<Places>(shownPlaces);
  // A trip opened from another view replaces what was picked, even over the same places.
  const openings = useStore(routeOpenings);
  const [followedOpenings, setFollowedOpenings] = useState(openings);
  if (!samePlaces(followed, shownPlaces) || followedOpenings !== openings) {
    setFollowed(shownPlaces);
    setFollowedOpenings(openings);
    setKeyed((current) => keyedPlaces(shownPlaces, current.next));
  }
  const shownQuery = placesQuery(shownPlaces);
  const draftQuery = placesQuery(draft);
  useEffect(() => {
    savePicked(
      tabStorage(),
      draftQuery === shownQuery ? null : { shown: shownQuery, draft: draftQuery },
    );
  }, [shownQuery, draftQuery]);

  const field = (key: "from" | "to") => {
    const place = draft[key];
    return {
      place: place ? placeText(place) : null,
      // Holds the visible text, so speaking that text reaches the button.
      changeLabel: place ? t("trip.change", { name: placeText(place) }) : "",
      clearLabel: place ? t("trip.clear", { name: place.name }) : "",
      pick: (city: City) => setKeyed((current) => ({ ...current, [key]: city })),
      clear: () => setKeyed((current) => ({ ...current, [key]: null })),
    };
  };

  return {
    draft,
    field,
    vias: {
      vias: keyed.vias,
      add: (city: City) => setKeyed((current) => withVia(current, city)),
      replace: (key: string, city: City) =>
        setKeyed((current) => withViaReplaced(current, key, city)),
      remove: (key: string) => setKeyed((current) => withoutVia(current, key)),
      move: (key: string, step: -1 | 1) => setKeyed((current) => movedVia(current, key, step)),
    },
    swap: () => setKeyed(swappedPlaces),
    clear: () => setKeyed((current) => ({ ...current, from: null, vias: [], to: null })),
  };
}
