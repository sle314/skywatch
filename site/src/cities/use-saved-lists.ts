import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { recallCityList } from "@/cities/city-lists";
import {
  type ListsAnswer,
  listSource,
  type MoveOutcome,
  type NotMovedList,
} from "@/cities/list-source";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { validName } from "@/cities/list-validation";
import {
  answerHere,
  type BrowserListsText,
  browserListsNote,
  type HeldText,
  heldMovedNotes,
  heldNote,
  isFromHere,
  type KeptNoteText,
  keptNote,
  type ListErrorText,
  listDraft,
  listErrorText,
  type PlacedAnswer,
  type SavedListsText,
  type SavedText,
  savedListsView,
  savedText,
  showsHeld,
  thrownAnswer,
  updateDraft,
  withoutHeld,
} from "@/cities/saved-lists.helpers";
import { useListPlace } from "@/cities/use-list-place";
import type { Translate } from "@/i18n";

type Status = { text: string; failed: boolean } | null;

export type UseSavedListsText = SavedListsText &
  ListErrorText &
  KeptNoteText &
  BrowserListsText &
  HeldText &
  SavedText &
  Translate<"savedLists.moved" | "savedLists.moveRefused">;

const LOADING = null;

export function useSavedLists(
  cities: ListCity[],
  start: string | undefined,
  onLoad: (list: SavedCityList) => void,
  t: UseSavedListsText,
) {
  const { place, account, expired, checkTimedOut } = useListPlace();
  const [open, setOpen] = useState(false);
  // Null while the lists are on their way (or where they are kept isn't known yet).
  const [loaded, setLoaded] = useState<PlacedAnswer | null>(LOADING);
  // Signed in: the lists still in this browser, offered to move into the account (null when they
  // can't be read).
  const [browserLists, setBrowserLists] = useState<SavedCityList[] | null>([]);
  const [refusals, setRefusals] = useState<{ id: string; text: string }[]>([]);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  // Read on opening and whenever where lists are kept changes while open: the header loading,
  // or a session found expired or switched, which turns to this browser's lists.
  useEffect(() => {
    if (!open || place === "unknown") {
      setLoaded(LOADING);
      return;
    }
    const inBrowser = listSource.browserLists();
    if (place === "browser") {
      setBrowserLists([]);
      setLoaded({
        place,
        account,
        answer: inBrowser ? { ok: true, lists: inBrowser } : { ok: false, error: "unreadable" },
      });
      return;
    }
    setBrowserLists(inBrowser);
    let current = true;
    setLoaded(LOADING);
    listSource.read().then((answer) => {
      const read = { place, account, answer };
      if (!current || !isFromHere(read, listSource.where())) return;
      setLoaded(read);
    });
    return () => {
      current = false;
    };
  }, [open, place, account]);

  /** Runs one change, showing `done` for its answer or why it failed; true when it succeeded. */
  const change = async (run: () => Promise<ListsAnswer>, done: (answer: ListsAnswer) => string) => {
    const from = listSource.where();
    setBusy(true);
    let answer: ListsAnswer;
    try {
      answer = await run();
    } catch (error) {
      answer = thrownAnswer(error, from.place);
    } finally {
      setBusy(false);
    }
    const changed = { ...from, answer };
    if (!isFromHere(changed, listSource.where())) {
      // A session found expired or switched (`signedOut`) lands here too: it has its own note.
      setStatus(null);
      return false;
    }
    if (!answer.ok) {
      setStatus({ text: listErrorText(answer.error, t), failed: true });
      return false;
    }
    setLoaded(changed);
    setStatus({ text: done(answer), failed: false });
    return true;
  };

  const confirmed = (question: string) => window.confirm(question);
  const hasCities = cities.length > 0;
  // Null too in the render between a place change and the effect reading the new place.
  const shown = answerHere(loaded, { place, account });
  const lists = shown?.ok ? shown.lists : [];
  const loading = place === "unknown" || shown === LOADING;
  // A change made before the lists arrive would be overwritten by them.
  const canChange = !loading && !busy;
  const kept = keptNote(place, checkTimedOut, t);
  const held = heldNote(shown, t);
  const holding = showsHeld(shown);
  const browserNote = browserListsNote(place, browserLists, holding, t);

  return {
    open,
    openChange: (next: boolean) => {
      setOpen(next);
      if (next) {
        setName("");
        setStatus(null);
        setRefusals([]);
      }
    },
    kept,
    held,
    heldMove: heldMovedNotes(shown, t),
    expired,
    // The check's failure replaces the spinner; the buttons stay disabled.
    loading: loading && !kept.failed,
    name,
    changeName: (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    canSave: hasCities && validName(name) !== null && canChange,
    canChange,
    canUpdate: hasCities && canChange && !holding,
    hasCities,
    status,
    rows: savedListsView(lists, t),
    empty: shown?.ok === true && shown.lists.length === 0,
    failure: shown && !shown.ok ? listErrorText(shown.error, t) : null,
    move: browserNote.move,
    browserUnreadable: browserNote.unreadable,
    // Gone with the move banner when a session found expired turns to this browser's lists.
    refusals: place === "account" && refusals.length > 0 ? refusals : null,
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
    remove: (list: SavedCityList) => {
      if (!confirmed(t("savedLists.confirmDelete", { name: list.name }))) return;
      change(
        async () => (holding ? listSource.removeHeld(list.id) : listSource.remove(list.id)),
        () => t("savedLists.deleted", { name: list.name }),
      );
    },
    /** Drops a list a move left held (one the account may refuse for good) from this browser. */
    removeHeld: (list: NotMovedList) => {
      if (!confirmed(t("savedLists.confirmDelete", { name: list.name }))) return;
      const answer = listSource.removeHeld(list.id);
      if (!answer.ok) {
        setStatus({ text: listErrorText(answer.error, t), failed: true });
        return;
      }
      setLoaded(
        (current) =>
          current && { ...current, answer: withoutHeld(current.answer, list.id, answer.lists) },
      );
      setStatus({ text: t("savedLists.deleted", { name: list.name }), failed: false });
    },
    moveToAccount: async () => {
      const from = listSource.where();
      setBusy(true);
      let outcome: MoveOutcome;
      try {
        outcome = await listSource.moveAll(browserLists ?? []);
      } catch (error) {
        setStatus({ text: listErrorText(thrownAnswer(error, from.place).error, t), failed: true });
        // Some lists may have moved before the throw; the browser shows which are left.
        setBrowserLists(listSource.browserLists());
        return;
      } finally {
        setBusy(false);
      }
      // Even when the session expired mid-move (its own note): the moved lists left this browser.
      setStatus(
        outcome.moved > 0
          ? { text: t("savedLists.moved", { count: outcome.moved }), failed: false }
          : null,
      );
      if (!isFromHere(from, listSource.where())) return;
      setBrowserLists(listSource.browserLists());
      if (outcome.lists) setLoaded({ ...from, answer: { ok: true, lists: outcome.lists } });
      setRefusals(
        outcome.refused.map(({ list, error }) => ({
          id: list.id,
          text: t("savedLists.moveRefused", { name: list.name, reason: listErrorText(error, t) }),
        })),
      );
    },
  };
}
