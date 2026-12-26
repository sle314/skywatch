import type { SavedCityList } from "@/cities/list-validation";
import { type SavedListsText, savedListsView } from "@/cities/saved-lists.helpers";
import type { Translate } from "@/i18n";
import { weekdayDate } from "@/i18n/format";
import { listRoutePlaces } from "@/trip/save-list/route-list.helpers";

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
  >;

/** A card per saved list: its name, what it holds, its first day when it has one, whether it has
 * a draft being edited (`edited`, by id), whether it can open as a route (`listRoutePlaces`), and the labels naming it on its buttons. Lists held for
 * an account out of reach (`holding`) can't be edited, only deleted from what is held. */
export function listsPageView(
  lists: SavedCityList[],
  edited: Set<string>,
  holding: boolean,
  t: ListsPageText,
) {
  return savedListsView(lists, t).map(({ list, summary }) => {
    const draft = edited.has(list.id);
    return {
      list,
      summary,
      firstDay: list.start ? t("lists.firstDay", { date: weekdayDate(list.start) }) : null,
      unsaved: draft ? t("lists.unsavedChanges") : null,
      canEdit: !holding,
      edit: t(draft ? "lists.continueEditing" : "lists.edit"),
      editLabel: t(draft ? "lists.continueEditingList" : "lists.editList", { name: list.name }),
      openLabel: t("lists.openList", { name: list.name }),
      routeLabel: listRoutePlaces(list.cities) ? t("lists.openRoute", { name: list.name }) : null,
      deleteLabel: t("lists.deleteList", { name: list.name }),
    };
  });
}
