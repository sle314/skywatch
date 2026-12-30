import type { SavedCityList } from "@/cities/list-validation";
import { type SavedListsText, savedListsView } from "@/cities/saved-lists.helpers";
import type { Translate } from "@/i18n";
import { isSavedRoute } from "@/trip/save-list/route-list.helpers";

export type LoadRouteText = SavedListsText & Translate<"trip.loadRouteOpen">;

/** The routes saved from the route view, kept with their settings, to load: each with what it
 * holds and its button's label. City lists stay on the Saved page. */
export function savedRoutesView(lists: SavedCityList[], t: LoadRouteText) {
  return savedListsView(lists.filter(isSavedRoute), t).map(({ list, summary }) => ({
    list,
    summary,
    label: t("trip.loadRouteOpen", { name: list.name }),
  }));
}
