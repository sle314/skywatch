import { useState } from "react";
import type { SavedCityList } from "@/cities/list-validation";
import { type ListLibraryText, useListLibrary } from "@/cities/use-list-library";
import { type LoadRouteText, savedRoutesView } from "@/trip/save-list/load-route.helpers";
import { useOpenListRoute } from "@/trip/save-list/use-open-list-route";

/** The saved routes, read while the dialog is open, and loading one into the route view. */
export function useLoadRoute(t: ListLibraryText & LoadRouteText) {
  const [open, setOpen] = useState(false);
  const library = useListLibrary(t, { active: open, withReport: false });
  const openRoute = useOpenListRoute();
  const routes = savedRoutesView(library.lists, t);
  const failure = library.kept.failed ? library.kept.text : library.failure;
  return {
    open,
    openChange: setOpen,
    loading: library.loading,
    failure,
    routes,
    hasRoutes: routes.length > 0,
    empty: !library.loading && failure === null && routes.length === 0,
    load: (list: SavedCityList) => {
      setOpen(false);
      openRoute(list);
    },
  };
}
