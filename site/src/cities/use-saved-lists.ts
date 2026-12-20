import { type ChangeEvent, type FormEvent, useState } from "react";
import { recallCityList } from "@/cities/city-lists";
import { listSource } from "@/cities/list-source";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { validName } from "@/cities/list-validation";
import {
  listDraft,
  type SavedListsText,
  type SavedText,
  savedListsView,
  savedText,
  updateDraft,
} from "@/cities/saved-lists.helpers";
import { type ListLibraryText, useListLibrary } from "@/cities/use-list-library";
import type { Translate } from "@/i18n";

export type UseSavedListsText = SavedListsText &
  ListLibraryText &
  SavedText &
  Translate<"savedLists.confirmUpdate" | "savedLists.updated">;

export function useSavedLists(
  cities: ListCity[],
  start: string | undefined,
  onLoad: (list: SavedCityList) => void,
  t: UseSavedListsText,
) {
  const [open, setOpen] = useState(false);
  const library = useListLibrary(open, t);
  const [name, setName] = useState("");
  const hasCities = cities.length > 0;
  const { change, confirmed, canChange } = library;

  return {
    ...library,
    open,
    openChange: (next: boolean) => {
      setOpen(next);
      if (next) {
        setName("");
        library.resetNotes();
      }
    },
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave: hasCities && validName(name) !== null && canChange,
    canUpdate: hasCities && canChange && !library.holding,
    hasCities,
    rows: savedListsView(library.lists, t),
    save: async (event: FormEvent) => {
      event.preventDefault();
      const trimmed = validName(name);
      if (!hasCities || trimmed === null) return;
      const saved = await change(
        () => listSource.create(listDraft(trimmed, cities, start)),
        (answer) => savedText(answer, trimmed, t),
      );
      if (saved) setName("");
    },
    load: (list: SavedCityList) => {
      onLoad({ ...list, cities: recallCityList(list) });
      setOpen(false);
    },
    update: (list: SavedCityList) => {
      if (!confirmed(t("savedLists.confirmUpdate", { name: list.name }))) return;
      change(
        () => listSource.update(updateDraft(list, cities, start), list.id),
        () => t("savedLists.updated", { name: list.name }),
      );
    },
  };
}
