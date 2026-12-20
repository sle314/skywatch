import {
  type CityListDraft,
  DuplicateListNameError,
  hasDays,
  InvalidListError,
  ListTooLongError,
  lastDay,
  SavedListsUnreadableError,
} from "@/cities/city-lists";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { MAX_LIST_CITIES } from "@/cities/list-validation";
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
  | "savedLists.tooLong"
  | "savedLists.invalid"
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

/** The draft that updates `list`. Without days the trip keeps no first day of its own, so the
 * list keeps the date it was saved with (a route reached within its departure day), which is
 * the day it opens on. */
export const updateDraft = (list: SavedCityList, cities: ListCity[], start?: string) =>
  listDraft(list.name, cities, start ?? (hasDays(cities) ? undefined : list.start));

export type ListWriteText = Translate<
  | "savedLists.duplicate"
  | "savedLists.tooLong"
  | "savedLists.invalid"
  | "savedLists.unreadable"
  | "savedLists.storageFailed"
>;

/** What to tell the user when saving, updating or deleting a list fails with `error`. */
export function listWriteError(error: unknown, t: ListWriteText): string {
  if (error instanceof DuplicateListNameError) return t("savedLists.duplicate");
  if (error instanceof ListTooLongError) return t("savedLists.tooLong", { max: MAX_LIST_CITIES });
  console.warn("city_list_save_failed", {
    error: error instanceof Error ? error.message : String(error),
  });
  if (error instanceof InvalidListError) return t("savedLists.invalid");
  return error instanceof SavedListsUnreadableError
    ? t("savedLists.unreadable")
    : t("savedLists.storageFailed");
}
