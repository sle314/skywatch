import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { citiesStore } from "@/cities/cities-store";
import type { SavedCityList } from "@/cities/list-validation";
import { type ListLibraryText, useListLibrary } from "@/cities/use-list-library";
import { compareOpening } from "@/forecast/forecast-workspace.helpers";
import { draftIds, keepDraft } from "@/lists/list-drafts";
import { editHref } from "@/lists/list-editor.helpers";
import { type ListsPageText, listSections, listsPageView } from "@/lists/lists-workspace.helpers";
import { tabStorage } from "@/shared/page-storage";
import { useOpenListRoute } from "@/trip/save-list/use-open-list-route";
import { preferencesSync } from "@/trip/sync/preferences-sync";

export type ListsWorkspaceText = ListLibraryText & ListsPageText;

/** Every saved list, read again each time the page shows, to open in Compare cities or as a
 * route, edit (the editor in place of the cards, at `?edit=<id>`) or delete. */
export function useListsWorkspace(t: ListsWorkspaceText) {
  const router = useRouter();
  const editing = useSearchParams().get("edit");
  const library = useListLibrary(t, { active: true, withReport: true });
  const openRoute = useOpenListRoute();
  // Started here too, so a route list's ticks opened from this page count as the visitor's,
  // not to be replaced by the account's when the route view reads it.
  useEffect(() => preferencesSync.start(), []);
  return {
    library,
    editing,
    notes: library,
    loading: library.loading,
    empty: library.empty,
    failure: library.failure,
    canChange: library.canChange,
    sections: listSections(
      listsPageView(library.lists, draftIds(tabStorage(), library.where), library.holding, t),
      t,
    ),
    /** Replaces the cities being compared with the list's, as loading a list always has. */
    open: (list: SavedCityList) => {
      const { trip, href } = compareOpening(list, new Date());
      citiesStore.set(trip);
      router.push(href);
    },
    openRoute,
    edit: (list: SavedCityList) => router.push(editHref(list.id)),
    remove: async (list: SavedCityList) => {
      if (await library.remove(list)) keepDraft(tabStorage(), list.id, null);
    },
  };
}
