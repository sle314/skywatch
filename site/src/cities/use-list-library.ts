import { useEffect, useEffectEvent, useState } from "react";
import {
  type ListsAnswer,
  listSource,
  type MoveOutcome,
  type NotMovedList,
} from "@/cities/list-source";
import type { SavedCityList } from "@/cities/list-validation";
import type { ListStatus } from "@/cities/save-new-list";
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
  listErrorText,
  type PlacedAnswer,
  rereadHere,
  showsHeld,
  thrownAnswer,
  withoutHeld,
} from "@/cities/saved-lists.helpers";
import { useListPlace } from "@/cities/use-list-place";
import type { Translate } from "@/i18n";

export type ListLibraryText = ListErrorText &
  KeptNoteText &
  BrowserListsText &
  HeldText &
  Translate<
    | "savedLists.moved"
    | "savedLists.moveRefused"
    | "savedLists.confirmDelete"
    | "savedLists.deleted"
  >;

const LOADING = null;

export type ListLibrary = ReturnType<typeof useListLibrary>;

/** The saved lists where they are kept (read while `active`, and again whenever that place or
 * account changes), what to say about them, and the changes every view of them makes: each
 * answer is tagged with the place and account it came from and dropped when either changed. */
export function useListLibrary(active: boolean, t: ListLibraryText) {
  const { place, account, expired, checkTimedOut } = useListPlace();
  // Null while the lists are on their way (or where they are kept isn't known yet).
  const [loaded, setLoaded] = useState<PlacedAnswer | null>(LOADING);
  // Signed in: the lists still in this browser, offered to move into the account (null when they
  // can't be read).
  const [browserLists, setBrowserLists] = useState<SavedCityList[] | null>([]);
  const [refusals, setRefusals] = useState<{ id: string; text: string }[]>([]);
  const [status, setStatus] = useState<ListStatus>(null);
  const [busy, setBusy] = useState(false);

  // Read while active and whenever where lists are kept changes then: the header loading, or a
  // session found expired or switched, which turns to this browser's lists.
  useEffect(() => {
    if (!active || place === "unknown") {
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
  }, [active, place, account]);

  /** Reads the lists again without showing them loading, so a change written next builds on
   * what is stored now: the answer (a failed one leaves the lists shown as they were, for the
   * change to report), or null, writing nothing, when lists are no longer kept where this view
   * read them (its own note says why). */
  const reread = async (): Promise<ListsAnswer | null> => {
    const from = listSource.where();
    if (from.place === "unknown" || !isFromHere({ place, account }, from)) return null;
    setBusy(true);
    let answer: ListsAnswer;
    try {
      answer = await listSource.read();
    } catch (error) {
      answer = thrownAnswer(error, from.place);
    } finally {
      setBusy(false);
    }
    const read = { ...from, answer };
    const here = rereadHere({ place, account }, read, listSource.where());
    if (here?.ok) setLoaded(read);
    return here;
  };

  // Another tab may have changed the lists while this one was hidden.
  const rereadOnShow = useEffectEvent(() => {
    if (document.visibilityState === "visible" && shown !== LOADING && !busy) void reread();
  });
  useEffect(() => {
    if (!active) return;
    document.addEventListener("visibilitychange", rereadOnShow);
    return () => document.removeEventListener("visibilitychange", rereadOnShow);
  }, [active]);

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
  // Null too in the render between a place change and the effect reading the new place.
  const shown = answerHere(loaded, { place, account });
  const loading = place === "unknown" || shown === LOADING;
  const kept = keptNote(place, checkTimedOut, t);
  const holding = showsHeld(shown);
  const browserNote = browserListsNote(place, browserLists, holding, t);

  return {
    place,
    where: { place, account },
    shown,
    lists: shown?.ok ? shown.lists : [],
    // A change made before the lists arrive would be overwritten by them.
    canChange: !loading && !busy,
    holding,
    kept,
    held: heldNote(shown, t),
    heldMove: heldMovedNotes(shown, t),
    expired,
    // The check's failure replaces the spinner; the buttons stay disabled.
    loading: loading && !kept.failed,
    status,
    setStatus,
    empty: shown?.ok === true && shown.lists.length === 0,
    failure: shown && !shown.ok ? listErrorText(shown.error, t) : null,
    move: browserNote.move,
    browserUnreadable: browserNote.unreadable,
    // Gone with the move banner when a session found expired turns to this browser's lists.
    refusals: place === "account" && refusals.length > 0 ? refusals : null,
    /** Clears what the last visit said, for a view opened again. */
    resetNotes: () => {
      setStatus(null);
      setRefusals([]);
    },
    change,
    reread,
    confirmed,
    /** Deletes the list after asking; true once it is gone. */
    remove: async (list: SavedCityList) => {
      if (!confirmed(t("savedLists.confirmDelete", { name: list.name }))) return false;
      return change(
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
