import { type ChangeEvent, type FormEvent, useState } from "react";
import {
  type CityStorage,
  DuplicateListNameError,
  deleteCityList,
  type ListCity,
  loadSavedCityLists,
  recallCityList,
  type SavedCityList,
  SavedListsUnreadableError,
  saveCityList,
  validName,
} from "@/cities/city-lists";
import { listDraft, type SavedListsText, savedListsView } from "@/cities/saved-lists.helpers";
import { pageStorage } from "@/shared/page-storage";

type Status = { text: string; failed: boolean } | null;

export function useSavedLists(
  cities: ListCity[],
  start: string | undefined,
  onLoad: (list: SavedCityList) => void,
  t: SavedListsText,
) {
  const [open, setOpen] = useState(false);
  // Null when the saved lists can't be read: storage is blocked or holds something else.
  const [lists, setLists] = useState<SavedCityList[] | null>([]);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<Status>(null);

  // Blocked storage reads as unreadable, as it does when the dialog opens.
  const write = (change: (storage: CityStorage) => SavedCityList[], done: string) => {
    try {
      const storage = pageStorage();
      if (!storage) throw new SavedListsUnreadableError();
      setLists(change(storage));
      setStatus({ text: done, failed: false });
      return true;
    } catch (error) {
      if (error instanceof DuplicateListNameError) {
        setStatus({ text: t("savedLists.duplicate"), failed: true });
        return false;
      }
      console.warn("city_list_save_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      const text =
        error instanceof SavedListsUnreadableError
          ? t("savedLists.unreadable")
          : t("savedLists.storageFailed");
      setStatus({ text, failed: true });
      return false;
    }
  };

  const confirmed = (question: string) => window.confirm(question);
  const hasCities = cities.length > 0;

  return {
    open,
    openChange: (next: boolean) => {
      setOpen(next);
      if (next) {
        const storage = pageStorage();
        setLists(storage && loadSavedCityLists(storage));
        setName("");
        setStatus(null);
      }
    },
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave: hasCities && validName(name) !== null,
    hasCities,
    status,
    rows: savedListsView(lists ?? [], t),
    empty: lists?.length === 0,
    unreadable: lists === null,
    save: (event: FormEvent) => {
      event.preventDefault();
      const trimmed = validName(name);
      if (!hasCities || trimmed === null) return;
      const saved = write(
        (storage) => saveCityList(storage, listDraft(trimmed, cities, start)),
        t("savedLists.saved", { name: trimmed }),
      );
      if (saved) setName("");
    },
    load: (list: SavedCityList) => {
      onLoad({ ...list, cities: recallCityList(list) });
      setOpen(false);
    },
    update: (list: SavedCityList) => {
      if (!confirmed(t("savedLists.confirmUpdate", { name: list.name }))) return;
      write(
        (storage) => saveCityList(storage, listDraft(list.name, cities, start), list.id),
        t("savedLists.updated", { name: list.name }),
      );
    },
    remove: (list: SavedCityList) => {
      if (!confirmed(t("savedLists.confirmDelete", { name: list.name }))) return;
      write(
        (storage) => deleteCityList(storage, list.id),
        t("savedLists.deleted", { name: list.name }),
      );
    },
  };
}
