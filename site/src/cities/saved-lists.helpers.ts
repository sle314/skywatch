import type { SavedCityList } from "@/cities/city-lists";
import type { Translate } from "@/i18n";

export type SavedListsText = Translate<
  | "savedLists.summary"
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
    summary: t("savedLists.summary", {
      count: list.cities.length,
      route: list.cities.map((city) => city.name).join(" → "),
    }),
    loadLabel: t("savedLists.loadList", { name: list.name }),
    updateLabel: t("savedLists.updateList", { name: list.name }),
    deleteLabel: t("savedLists.deleteList", { name: list.name }),
  }));
}
