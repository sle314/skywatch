import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { citiesStore } from "@/cities/cities-store";
import type { CityListDraft } from "@/cities/city-lists";
import { listSource } from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import { validName } from "@/cities/list-validation";
import { type SaveNewListText, saveNewList } from "@/cities/save-new-list";
import { type ListLibraryText, useListLibrary } from "@/cities/use-list-library";
import { compareOpening } from "@/forecast/forecast-workspace.helpers";
import type { Translate } from "@/i18n";
import { tabStorage } from "@/shared/page-storage";
import { loadTrip } from "@/trip/address/trip-storage";
import { loadTie, type RouteListTie, saveTie, tieTo } from "@/trip/save-list/route-list-tie";
import {
  type RouteSaveChoiceText,
  type RouteSourceChoice,
  routeSaveChoice,
  updateLostNote,
  updateOffReasons,
} from "@/trip/save-list/save-route-list.helpers";
import { highlightsStore } from "@/weather/highlights-store";

export type SaveRouteListText = SaveNewListText &
  ListLibraryText &
  RouteSaveChoiceText &
  Translate<
    | "savedLists.updated"
    | "trip.saveRouteAsNew"
    | "trip.saveRouteName"
    | "savedLists.updateWaits"
    | "savedLists.cantReach"
    | "savedLists.noLongerFits"
    | "lists.gone"
  >;

/** The dialog that saves a route's `draft` as a city list, in the account when signed in and
 * in this browser otherwise, or updates the list the route was opened from or last saved as,
 * then offers to open it in Compare cities, where it replaces the cities being compared. */
export function useSaveRouteList(draft: CityListDraft | null, t: SaveRouteListText) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const library = useListLibrary(t, { active: open, withReport: false });
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<SavedCityList | null>(null);
  const [tie, setTie] = useState<RouteListTie | null>(null);
  // The list Update offered as it was pressed, kept on screen while the lists are read again and,
  // with why, once that list is gone, so the focus stays on Update.
  const [pressed, setPressed] = useState<{
    choice: RouteSourceChoice;
    lostNote: string | null;
  } | null>(null);
  const source = routeSaveChoice(library.shown, tie, draft, t);
  const lostNote = source ? null : (pressed?.lostNote ?? null);
  const offered = source ?? pressed?.choice ?? null;
  const canUpdate = source?.canUpdate === true && library.canChange;
  const updateOff = updateOffReasons(
    offered,
    library.canChange,
    library.holding,
    lostNote !== null,
  );

  /** Ties the route to `list` as saved, so Save offers to update it next; still as opened from it
   * when it is the list the route was opened from. */
  const tieToSaved = (list: SavedCityList) => {
    const trip = loadTrip(tabStorage());
    const opened = tie?.opened === true && tie.id === list.id;
    const next = {
      ...tieTo(list, draft?.start ?? null, highlightsStore.getSnapshot(), trip),
      opened,
    };
    saveTie(tabStorage(), next);
    setTie(next);
    setSaved(list);
  };

  return {
    open,
    ready: draft !== null,
    openChange: (next: boolean) => {
      if (next) {
        if (draft === null) return;
        setName(draft.name);
        setSaved(null);
        setTie(loadTie(tabStorage()));
        setPressed(null);
        library.resetNotes();
      }
      setOpen(next);
    },
    countsDays: draft?.start !== undefined,
    keepsSettings: Boolean(draft?.route),
    settingsTooLong: draft?.route === null,
    notes: library,
    source: offered,
    lostNote,
    nameLabel: t(offered ? "trip.saveRouteAsNew" : "trip.saveRouteName"),
    canUpdate,
    updateOff,
    updateWaits: updateOff.includes("busy") ? t("savedLists.updateWaits") : null,
    update: async () => {
      // The button stays pressable while turned off, so focus isn't lost while it saves.
      if (!source || !canUpdate) return;
      setPressed({ choice: source, lostNote: null });
      // Another tab may have changed or deleted the list since the dialog read it.
      const read = await library.reread();
      setPressed(null);
      if (read === null) return;
      const now = read.ok ? routeSaveChoice(read, tie, draft, t) : source;
      if (!now?.canUpdate) {
        const lost = updateLostNote(read, source.list.id, now);
        if (!lost) return;
        const text = t(lost, { name: source.list.name });
        if (now) library.setStatus({ text, failed: true });
        else setPressed({ choice: source, lostNote: text });
        return;
      }
      if (now.confirm && !library.confirmed(now.confirm)) return;
      const lists = await library.change(
        () => listSource.update(now.draft, now.list.id),
        () => t("savedLists.updated", { name: now.list.name }),
      );
      const updated = lists?.find((list) => list.id === now.list.id);
      if (updated) tieToSaved(updated);
    },
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave: (draft?.cities.length ?? 0) > 0 && validName(name) !== null && library.canChange,
    saved: saved !== null,
    save: async (event: FormEvent) => {
      event.preventDefault();
      const trimmed = validName(name);
      if (trimmed === null || !draft || draft.cities.length === 0) return;
      const result = await library.whileBusy(() => saveNewList({ ...draft, name: trimmed }, t));
      library.took(result.answer);
      library.setStatus(result.status);
      // A list saved before stays on offer when this save failed or was dropped.
      if (result.saved) tieToSaved(result.saved);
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
