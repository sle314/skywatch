import { useEffect, useState, useSyncExternalStore } from "react";
import type { Translate } from "@/i18n";
import { tabStorage } from "@/shared/page-storage";
import { routeOpenings } from "@/trip/route-opening";
import { keptPlaces, loadPicked, placesQuery, savePicked } from "@/trip/trip-storage";
import { type Places, placesOf, placeText, samePlaces } from "@/trip/trip-workspace.helpers";
import type { City } from "@/weather/types";

const NO_PLACES: Places = { from: null, via: null, to: null };

/** The places being chosen in the fields, starting from the ones `shown`: the address's trip, or
 * a kept one's places waiting for Find routes. */
export function useTripPlaces(shown: Places, t: Translate<"trip.clear">) {
  // When the places shown change (a link, a find, a kept trip's places waiting for Find routes),
  // the fields show them again; the same ones again (the view shown again) leave what was typed.
  const shownPlaces = placesOf(shown);
  // Places picked before Next dropped this page (it keeps only the last few shown) come back.
  const [draft, setDraft] = useState<Places>(
    () => keptPlaces(loadPicked(tabStorage()), shownPlaces) ?? shownPlaces,
  );
  const [followed, setFollowed] = useState<Places>(shownPlaces);
  // A trip opened from another view replaces what was picked, even over the same places.
  const openings = useSyncExternalStore(routeOpenings.subscribe, routeOpenings.count, () => 0);
  const [followedOpenings, setFollowedOpenings] = useState(openings);
  if (!samePlaces(followed, shownPlaces) || followedOpenings !== openings) {
    setFollowed(shownPlaces);
    setFollowedOpenings(openings);
    setDraft(shownPlaces);
  }
  const shownQuery = placesQuery(shownPlaces);
  const draftQuery = placesQuery(draft);
  useEffect(() => {
    savePicked(
      tabStorage(),
      draftQuery === shownQuery ? null : { shown: shownQuery, draft: draftQuery },
    );
  }, [shownQuery, draftQuery]);

  const field = (key: keyof Places) => {
    const place = draft[key];
    return {
      place: place ? placeText(place) : null,
      clearLabel: place ? t("trip.clear", { name: place.name }) : "",
      pick: (city: City) => setDraft((current) => ({ ...current, [key]: city })),
      clear: () => setDraft((current) => ({ ...current, [key]: null })),
    };
  };

  return {
    draft,
    field,
    swap: () => setDraft((current) => ({ ...current, from: current.to, to: current.from })),
    clear: () => setDraft(NO_PLACES),
  };
}
