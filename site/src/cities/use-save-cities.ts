import { type ChangeEvent, type FormEvent, useState } from "react";
import { listSource } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { validName } from "@/cities/list-validation";
import { type SaveChoiceText, saveChoice } from "@/cities/save-cities.helpers";
import { saveNewList } from "@/cities/save-new-list";
import { listDraft, type SavedText } from "@/cities/saved-lists.helpers";
import { type ListLibraryText, useListLibrary } from "@/cities/use-list-library";
import type { WorkingTrip } from "@/cities/working-trip";
import type { Translate } from "@/i18n";

export type SaveCitiesText = ListLibraryText &
  SaveChoiceText &
  SavedText &
  Translate<
    | "savedLists.updated"
    | "savedLists.moveHint"
    | "savedLists.saveAsNew"
    | "savedLists.name"
    | "lists.gone"
  >;

export interface SaveCitiesProps {
  /** The working trip: its cities, its own first day and the list it came from. */
  trip: WorkingTrip;
  /** The first day a new list is saved with: the day the comparison shows for a trip with days. */
  start: string | undefined;
  /** Called with the list as saved and the first day of the trip saved, so the trip can be
   * tied to it. */
  onSaved: (saved: SavedCityList, sentStart?: string) => void;
}

/** The Save dialog: update the list the cities came from, or save them as a new one. Its read
 * is a plain one, leaving a held-move report for the Lists page to show. */
export function useSaveCities({ trip, start, onSaved }: SaveCitiesProps, t: SaveCitiesText) {
  const [open, setOpen] = useState(false);
  const library = useListLibrary(t, { active: open, withReport: false });
  const [name, setName] = useState("");
  const hasCities = trip.cities.length > 0;
  const { source, cantReach } = saveChoice(library.shown, trip, t);

  return {
    open,
    openChange: (next: boolean) => {
      setOpen(next);
      if (next) {
        setName("");
        library.resetNotes();
      }
    },
    hasCities,
    notes: library,
    loading: library.loading,
    source,
    updates: source !== null,
    nameLabel: t(source ? "savedLists.saveAsNew" : "savedLists.name"),
    cantReach,
    moveHint: library.move ? t("savedLists.moveHint") : null,
    canUpdate: source?.canUpdate === true && library.canChange,
    update: async () => {
      if (!source) return;
      // Another tab may have changed or deleted the list since the dialog read it.
      const read = await library.reread();
      // Lists are kept elsewhere now (signed out or switched): that has its own note.
      if (read === null) return;
      const choice = read.ok ? saveChoice(read, trip, t) : { source, cantReach: null };
      const now = choice.source;
      if (!now?.canUpdate) {
        // Out of reach, the dialog says so itself.
        if (!now && !choice.cantReach) library.setStatus({ text: t("lists.gone"), failed: true });
        return;
      }
      if (now.confirm && !library.confirmed(now.confirm)) return;
      const lists = await library.change(
        () => listSource.update(now.draft, now.list.id),
        () => t("savedLists.updated", { name: now.list.name }),
      );
      const saved = lists?.find((list) => list.id === now.list.id);
      if (saved) onSaved(saved, trip.start);
    },
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave: hasCities && validName(name) !== null && library.canChange,
    save: async (event: FormEvent) => {
      event.preventDefault();
      const trimmed = validName(name);
      if (!hasCities || trimmed === null) return;
      const result = await library.whileBusy(() =>
        saveNewList(listDraft(trimmed, trip.cities, start), t),
      );
      library.took(result.answer);
      library.setStatus(result.status);
      if (result.saved) {
        setName("");
        onSaved(result.saved);
      }
    },
  };
}
