import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { citiesStore } from "@/cities/cities-store";
import { type CityListDraft, recallCityList } from "@/cities/city-lists";
import { type ListsAnswer, listSource, newListId } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { validName } from "@/cities/list-validation";
import {
  answerHere,
  type KeptNoteText,
  keptNote,
  type ListErrorText,
  listErrorText,
  type SavedText,
  savedText,
  thrownAnswer,
} from "@/cities/saved-lists.helpers";
import { useListPlace } from "@/cities/use-list-place";
import { dateHref, listOpening } from "@/forecast/forecast-workspace.helpers";

export type SaveRouteListText = ListErrorText & KeptNoteText & SavedText;

type Status = { text: string; failed: boolean } | null;

/** The dialog that saves a route's `draft` as a city list, in the account when signed in and
 * in this browser otherwise, then offers to open it in Compare cities, where it replaces the
 * cities being compared. */
export function useSaveRouteList(draft: CityListDraft, t: SaveRouteListText) {
  const router = useRouter();
  const { place, expired, checkTimedOut } = useListPlace();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const [saved, setSaved] = useState<SavedCityList | null>(null);
  const [busy, setBusy] = useState(false);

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
    kept: keptNote(place, checkTimedOut, t),
    expired,
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave: draft.cities.length > 0 && validName(name) !== null && place !== "unknown" && !busy,
    status,
    saved: saved !== null,
    save: async (event: FormEvent) => {
      event.preventDefault();
      const trimmed = validName(name);
      if (trimmed === null || draft.cities.length === 0) return;
      const id = newListId();
      const from = listSource.where();
      setBusy(true);
      let saving: ListsAnswer;
      try {
        saving = await listSource.create({ ...draft, name: trimmed }, id);
      } catch (error) {
        saving = thrownAnswer(error, from.place);
      } finally {
        setBusy(false);
      }
      // An answer from before a session was found expired or switched (`signedOut` lands here
      // too) is dropped: the expired session has its own note.
      const answer = answerHere({ ...from, answer: saving }, listSource.where());
      if (answer === null) {
        setStatus(null);
      } else if (answer.ok) {
        setSaved(answer.lists.find((list) => list.id === id) ?? null);
        setStatus({ text: savedText(answer, trimmed, t), failed: false });
      } else {
        // A list saved before stays on offer.
        setStatus({ text: listErrorText(answer.error, t), failed: true });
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
      router.push(dateHref("/", date));
    },
  };
}
