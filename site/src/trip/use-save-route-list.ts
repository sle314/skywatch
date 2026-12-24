import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { citiesStore } from "@/cities/cities-store";
import type { CityListDraft } from "@/cities/city-lists";
import type { SavedCityList } from "@/cities/list-validation";
import { validName } from "@/cities/list-validation";
import { type ListStatus, type SaveNewListText, saveNewList } from "@/cities/save-new-list";
import { type KeptNoteText, keptNote } from "@/cities/saved-lists.helpers";
import { useListPlace } from "@/cities/use-list-place";
import { compareOpening } from "@/forecast/forecast-workspace.helpers";

export type SaveRouteListText = SaveNewListText & KeptNoteText;

/** The dialog that saves a route's `draft` as a city list, in the account when signed in and
 * in this browser otherwise, then offers to open it in Compare cities, where it replaces the
 * cities being compared. */
export function useSaveRouteList(draft: CityListDraft | null, t: SaveRouteListText) {
  const router = useRouter();
  const { place, expired, checkTimedOut } = useListPlace();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<ListStatus>(null);
  const [saved, setSaved] = useState<SavedCityList | null>(null);
  const [busy, setBusy] = useState(false);

  return {
    open,
    ready: draft !== null,
    openChange: (next: boolean) => {
      if (next) {
        if (draft === null) return;
        setName(draft.name);
        setStatus(null);
        setSaved(null);
      }
      setOpen(next);
    },
    countsDays: draft?.start !== undefined,
    keepsSettings: Boolean(draft?.route),
    settingsTooLong: draft?.route === null,
    kept: keptNote(place, checkTimedOut, t),
    expired,
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave:
      (draft?.cities.length ?? 0) > 0 && validName(name) !== null && place !== "unknown" && !busy,
    status,
    saved: saved !== null,
    save: async (event: FormEvent) => {
      event.preventDefault();
      const trimmed = validName(name);
      if (trimmed === null || !draft || draft.cities.length === 0) return;
      setBusy(true);
      try {
        const result = await saveNewList({ ...draft, name: trimmed }, t);
        // A list saved before stays on offer when this save failed or was dropped.
        if (result.answer?.ok) setSaved(result.saved);
        setStatus(result.status);
      } finally {
        setBusy(false);
      }
    },
    openInCompare: () => {
      if (!saved) return;
      // As opening it from the saved lists would: its first day moved within the forecast, and
      // the Days setting raised there to reach the date in the address.
      const { trip, href } = compareOpening(saved, new Date());
      citiesStore.set(trip);
      setOpen(false);
      router.push(href);
    },
  };
}
