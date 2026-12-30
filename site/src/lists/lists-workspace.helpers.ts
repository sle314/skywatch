import type { SavedCityList } from "@/cities/list-validation";
import { type SavedListsText, savedListsView } from "@/cities/saved-lists.helpers";
import type { Translate } from "@/i18n";
import { weekdayDate } from "@/i18n/format";
import { isSavedRoute, listRoutePlaces } from "@/trip/save-list/route-list.helpers";

export type ListsPageText = SavedListsText &
  Translate<
    | "lists.firstDay"
    | "lists.openList"
    | "lists.openRoute"
    | "lists.deleteList"
    | "lists.edit"
    | "lists.continueEditing"
    | "lists.editList"
    | "lists.continueEditingList"
    | "lists.unsavedChanges"
    | "lists.routes"
    | "lists.cityLists"
  >;

/** A card per saved list: its name, what it holds, its first day when it has one, whether it has
 * a draft being edited (`edited`, by id), and the labels naming it on its buttons: a route saved
 * from the route view (`isSavedRoute`) opens as a route first (`primaryRoute`), a city list that
 * can open as one offers it second (`secondaryRoute`). Lists held for an account out of reach (`holding`) can't be edited, only
 * deleted from what is held. */
export function listsPageView(
  lists: SavedCityList[],
  edited: Set<string>,
  holding: boolean,
  t: ListsPageText,
) {
  return savedListsView(lists, t).map(({ list, summary }) => {
    const draft = edited.has(list.id);
    const routeLabel = listRoutePlaces(list.cities)
      ? t("lists.openRoute", { name: list.name })
      : null;
    const savedRoute = isSavedRoute(list);
    return {
      list,
      summary,
      firstDay: list.start ? t("lists.firstDay", { date: weekdayDate(list.start) }) : null,
      unsaved: draft ? t("lists.unsavedChanges") : null,
      canEdit: !holding,
      edit: t(draft ? "lists.continueEditing" : "lists.edit"),
      editLabel: t(draft ? "lists.continueEditingList" : "lists.editList", { name: list.name }),
      openLabel: t("lists.openList", { name: list.name }),
      primaryRoute: savedRoute ? routeLabel : null,
      secondaryRoute: savedRoute ? null : routeLabel,
      deleteLabel: t("lists.deleteList", { name: list.name }),
    };
  });
}

export type ListRow = ReturnType<typeof listsPageView>[number];

/** The cards under a heading each, routes first; a heading with no cards is left out. */
export function listSections(rows: ListRow[], t: ListsPageText) {
  return [
    {
      key: "routes",
      title: t("lists.routes"),
      rows: rows.filter((row) => row.primaryRoute !== null),
    },
    {
      key: "lists",
      title: t("lists.cityLists"),
      rows: rows.filter((row) => row.primaryRoute === null),
    },
  ].filter((section) => section.rows.length > 0);
}
