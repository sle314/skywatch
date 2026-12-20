import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { citiesStore } from "@/cities/cities-store";
import {
  type CityListDraft,
  recallCityList,
  SavedListsUnreadableError,
  saveCityList,
} from "@/cities/city-lists";
import type { SavedCityList } from "@/cities/list-validation";
import { validName } from "@/cities/list-validation";
import { type ListWriteText, listWriteError } from "@/cities/saved-lists.helpers";
import { listOpening } from "@/forecast/forecast-workspace.helpers";
import type { Translate } from "@/i18n";
import { pageStorage } from "@/shared/page-storage";

export type SaveRouteListText = ListWriteText & Translate<"savedLists.saved">;

type Status = { text: string; failed: boolean } | null;

/** The dialog that saves a route's `draft` as a city list, then offers to open it in Compare
 * cities, where it replaces the cities being compared. */
export function useSaveRouteList(draft: CityListDraft, t: SaveRouteListText) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const [saved, setSaved] = useState<SavedCityList | null>(null);

  return {
    open,
    openChange: (next: boolean) => {
      setOpen(next);
      if (next) {
        setName(draft.name);
        setStatus(null);
        setSaved(null);
      }
    },
    countsDays: draft.start !== undefined,
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave: draft.cities.length > 0 && validName(name) !== null,
    status,
    saved: saved !== null,
    save: (event: FormEvent) => {
      event.preventDefault();
      const trimmed = validName(name);
      if (trimmed === null || draft.cities.length === 0) return;
      const id = crypto.randomUUID();
      try {
        // Blocked storage reads as unreadable, as it does in the saved lists dialog.
        const storage = pageStorage();
        if (!storage) throw new SavedListsUnreadableError();
        const lists = saveCityList(storage, { ...draft, name: trimmed }, id);
        setSaved(lists.find((list) => list.id === id) ?? null);
        setStatus({ text: t("savedLists.saved", { name: trimmed }), failed: false });
      } catch (error) {
        // A list saved before stays on offer.
        setStatus({ text: listWriteError(error, t), failed: true });
      }
    },
    openInCompare: () => {
      if (!saved) return;
      // As loading it from the saved lists on Compare would: its first day moved within the
      // forecast, and the Days setting raised there to reach the date in the address.
      const { trip, date } = listOpening(
        "compare",
        { ...saved, cities: recallCityList(saved) },
        new Date(),
      );
      citiesStore.set(trip);
      setOpen(false);
      router.push(date ? `/?date=${date}` : "/");
    },
  };
}
