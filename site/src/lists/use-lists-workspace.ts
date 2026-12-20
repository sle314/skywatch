import { useRouter } from "next/navigation";
import { citiesStore } from "@/cities/cities-store";
import type { SavedCityList } from "@/cities/list-validation";
import { type ListLibraryText, useListLibrary } from "@/cities/use-list-library";
import { compareOpening } from "@/forecast/forecast-workspace.helpers";
import { type ListsPageText, listsPageView } from "@/lists/lists-workspace.helpers";

export type ListsWorkspaceText = ListLibraryText & ListsPageText;

/** Every saved list, read again each time the page shows, to open in Compare cities or delete. */
export function useListsWorkspace(t: ListsWorkspaceText) {
  const router = useRouter();
  const library = useListLibrary(true, t);
  return {
    notes: library,
    loading: library.loading,
    empty: library.empty,
    failure: library.failure,
    canChange: library.canChange,
    rows: listsPageView(library.lists, t),
    /** Replaces the cities being compared with the list's, as loading a list always has. */
    open: (list: SavedCityList) => {
      const { trip, href } = compareOpening(list, new Date());
      citiesStore.set(trip);
      router.push(href);
    },
    remove: library.remove,
  };
}
