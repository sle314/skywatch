import {
  type CityListDraft,
  hasDays,
  type ListCity,
  lastDay,
  type SavedCityList,
} from "@/cities/city-lists";
import type { Translate } from "@/i18n";

export type SavedListsText = Translate<
  | "savedLists.summary"
  | "savedLists.summaryDays"
  | "savedLists.loadList"
  | "savedLists.updateList"
  | "savedLists.deleteList"
  | "savedLists.confirmUpdate"
  | "savedLists.confirmDelete"
  | "savedLists.saved"
  | "savedLists.updated"
  | "savedLists.deleted"
  | "savedLists.duplicate"
  | "savedLists.storageFailed"
  | "savedLists.unreadable"
>;

export function savedListsView(lists: SavedCityList[], t: SavedListsText) {
  return lists.map((list) => ({
    list,
    summary: t(hasDays(list.cities) ? "savedLists.summaryDays" : "savedLists.summary", {
      count: list.cities.length,
      days: lastDay(list.cities) + 1,
      route: list.cities.map((city) => city.name).join(" → "),
    }),
    loadLabel: t("savedLists.loadList", { name: list.name }),
    updateLabel: t("savedLists.updateList", { name: list.name }),
    deleteLabel: t("savedLists.deleteList", { name: list.name }),
  }));
}

/** The list to save, with the trip's first day when it has one, so loading it shows the same
 * days again. */
export function listDraft(name: string, cities: ListCity[], start?: string): CityListDraft {
  return start ? { name, cities, start } : { name, cities };
}
