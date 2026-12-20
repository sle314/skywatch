import type { SavedCityList } from "@/cities/list-validation";
import { type SavedListsText, savedListsView } from "@/cities/saved-lists.helpers";
import type { Translate } from "@/i18n";
import { weekdayDate } from "@/i18n/format";

export type ListsPageText = SavedListsText &
  Translate<"lists.firstDay" | "lists.openList" | "lists.deleteList">;

/** A card per saved list: its name, what it holds, its first day when it has one, and the
 * labels naming it on its buttons. */
export function listsPageView(lists: SavedCityList[], t: ListsPageText) {
  return savedListsView(lists, t).map(({ list, summary }) => ({
    list,
    summary,
    firstDay: list.start ? t("lists.firstDay", { date: weekdayDate(list.start) }) : null,
    openLabel: t("lists.openList", { name: list.name }),
    deleteLabel: t("lists.deleteList", { name: list.name }),
  }));
}
