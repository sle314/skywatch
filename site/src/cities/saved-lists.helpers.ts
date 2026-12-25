import { type CityListDraft, hasDays, lastDay } from "@/cities/city-lists";
import type {
  ListError,
  ListPlace,
  ListsAnswer,
  ListWhere,
  NotMovedList,
} from "@/cities/list-source";
import type { ListCity, SavedCityList } from "@/cities/list-validation";
import { MAX_LIST_CITIES, MAX_LISTS } from "@/cities/list-validation";
import type { Translate } from "@/i18n";
import { errorMessage } from "@/shared/error-message";

export type SavedListsText = Translate<"savedLists.summary" | "savedLists.summaryDays">;

/** Each list with a line on what it holds: how many places, over how many days, in order. */
export function savedListsView(lists: SavedCityList[], t: SavedListsText) {
  return lists.map((list) => ({
    list,
    summary: t(hasDays(list.cities) ? "savedLists.summaryDays" : "savedLists.summary", {
      count: list.cities.length,
      days: lastDay(list.cities) + 1,
      route: list.cities.map((city) => city.name).join(" → "),
    }),
  }));
}

/** The list to save, with the trip's first day when it has one, so loading it shows the same
 * days again. */
export function listDraft(
  name: string,
  cities: ListCity[],
  start?: string,
): Omit<CityListDraft, "route"> {
  return start ? { name, cities, start } : { name, cities };
}

/** The draft that updates `list`. Without days the trip keeps no first day of its own, so the
 * list keeps the date it was saved with (a route reached within its departure day), which is
 * the day it opens on. It leaves the route settings out, so the stored ones stay, even when
 * another tab or a newer version wrote them after this list was read. */
export function updateDraft(
  list: SavedCityList,
  cities: ListCity[],
  start?: string,
): CityListDraft {
  return listDraft(list.name, cities, start ?? (hasDays(cities) ? undefined : list.start));
}

export type ListErrorText = Translate<
  | "savedLists.duplicate"
  | "savedLists.tooLong"
  | "savedLists.invalid"
  | "savedLists.tooMany"
  | "savedLists.unavailable"
  | "savedLists.rateLimited"
  | "savedLists.signedOut"
  | "savedLists.unreadable"
  | "savedLists.storageFailed"
>;

/** What to tell the user when reading, saving, updating, deleting or moving a list fails. */
export function listErrorText(error: ListError, t: ListErrorText): string {
  switch (error) {
    case "tooLong":
      return t("savedLists.tooLong", { max: MAX_LIST_CITIES });
    case "tooMany":
      return t("savedLists.tooMany", { max: MAX_LISTS });
    default:
      return t(`savedLists.${error}`);
  }
}

export type BrowserListsText = Translate<"savedLists.browserLists" | "savedLists.unreadable">;

/** Signed in, what to say about the lists left in this browser (`inBrowser`, null when they can't
 * be read): how many to offer to move, or that they can't be read, so a visitor whose lists are
 * stuck there is told. Nothing in the browser's own place, nor while the account can't be reached
 * (`held`), as nothing can move then. */
export function browserListsNote(
  place: ListPlace,
  inBrowser: SavedCityList[] | null,
  held: boolean,
  t: BrowserListsText,
): { move: { label: string } | null; unreadable: string | null } {
  if (place !== "account" || held) return { move: null, unreadable: null };
  if (inBrowser === null) return { move: null, unreadable: t("savedLists.unreadable") };
  const move =
    inBrowser.length > 0
      ? { label: t("savedLists.browserLists", { count: inBrowser.length }) }
      : null;
  return { move, unreadable: null };
}

export type HeldText = Translate<
  | "savedLists.heldHere"
  | "savedLists.heldMoved"
  | "savedLists.heldRenamed"
  | "savedLists.heldNotMoved"
  | "savedLists.removeHeld"
> &
  ListErrorText;

/** While the account can't be reached, the note saying the lists shown are those held here. */
export const heldNote = (shown: ListsAnswer | null, t: HeldText): string | null =>
  showsHeld(shown) ? t("savedLists.heldHere") : null;

/** Whether the lists shown are those held in this browser while the account can't be reached:
 * then Update is off and Delete only drops a list from what is held, as the account's own
 * lists can't be reached to change. */
export const showsHeld = (shown: ListsAnswer | null): boolean =>
  shown?.ok === true && shown.heldHere === true;

/** After a read, what it did with the lists held in this browser: `notes` on how many it moved
 * into the account and each one the account holds under another name, and each list still held,
 * with why (`kept`), offering to remove it from this browser, as the account may refuse it for
 * good. */
export function heldMovedNotes(
  shown: ListsAnswer | null,
  t: HeldText,
): { notes: string[]; kept: { list: NotMovedList; text: string; removeLabel: string }[] } {
  if (!shown?.ok) return { notes: [], kept: [] };
  const moved = shown.moved ?? [];
  const count = moved.length > 0 ? [t("savedLists.heldMoved", { count: moved.length })] : [];
  const renamed = moved
    .filter((list) => list.as !== list.name)
    .map((list) => t("savedLists.heldRenamed", { name: list.name, as: list.as }));
  const kept = (shown.notMoved ?? []).map((list) => ({
    list,
    text: t("savedLists.heldNotMoved", { name: list.name, reason: listErrorText(list.error, t) }),
    removeLabel: t("savedLists.removeHeld", { name: list.name }),
  }));
  return { notes: [...count, ...renamed], kept };
}

/** `shown` once the held list with `id` is removed from this browser, leaving `held`: its note
 * goes, and so does its row where the lists shown are the held ones. */
export function withoutHeld(shown: ListsAnswer, id: string, held: SavedCityList[]): ListsAnswer {
  if (!shown.ok) return shown;
  return {
    ...shown,
    lists: shown.heldHere ? held : shown.lists,
    notMoved: shown.notMoved?.filter((list) => list.id !== id),
  };
}

export type SavedText = Translate<"savedLists.saved" | "savedLists.savedHere">;

/** What to say after saving a new list called `name`: where the account couldn't be reached,
 * that it is kept in this browser for now. */
export const savedText = (answer: ListsAnswer, name: string, t: SavedText): string =>
  t(answer.ok && answer.heldHere ? "savedLists.savedHere" : "savedLists.saved", { name });

export type KeptNoteText = Translate<
  | "savedLists.keptInBrowser"
  | "savedLists.keptInAccount"
  | "savedLists.keptNowhereYet"
  | "savedLists.keptCheckFailed"
>;

/** How long the dialogs wait for the header to say whether someone is signed in. */
export const PLACE_CHECK_MS = 10_000;

const KEPT = {
  unknown: "savedLists.keptNowhereYet",
  browser: "savedLists.keptInBrowser",
  account: "savedLists.keptInAccount",
} as const;

/** Where the lists a dialog shows are kept, for its note; a failure once the header has taken
 * longer than `PLACE_CHECK_MS`, as guessing the browser could split a signed-in visitor's lists. */
export function keptNote(
  place: ListPlace,
  checkTimedOut: boolean,
  t: KeptNoteText,
): { text: string; failed: boolean } {
  if (place === "unknown" && checkTimedOut) {
    return { text: t("savedLists.keptCheckFailed"), failed: true };
  }
  return { text: t(KEPT[place]), failed: false };
}

/** The failure to show for a call that threw rather than answering (a bug, logged), so the
 * dialog says the change failed and stays usable. */
export function thrownAnswer(error: unknown, place: ListPlace): { ok: false; error: ListError } {
  console.error("saved_lists_call_threw", {
    error: errorMessage(error),
  });
  return { ok: false, error: place === "account" ? "unavailable" : "storageFailed" };
}

/** An answer about the lists, with where they were kept, and in which account, when the call
 * was made. */
export type PlacedAnswer = ListWhere & { answer: ListsAnswer };

/** Whether a call made with lists kept `from` is about where they are kept `now` (same place and
 * account); otherwise its lists would show, and Update copy them, as the wrong place's. Neither
 * changes back within a page, so comparing is enough. */
export const isFromHere = (from: ListWhere, now: ListWhere) =>
  from.place === now.place && from.account === now.account;

/** The answer to show with lists kept `now`; null, as still loading, when the last one came
 * from elsewhere. */
export const answerHere = (loaded: PlacedAnswer | null, now: ListWhere): ListsAnswer | null =>
  loaded && isFromHere(loaded, now) ? loaded.answer : null;

/** A read made again before a change (`read`), for the change to build on: its answer, failed or
 * not; null when lists are no longer kept where the view read them (`viewed`), as when the session
 * was found expired or switched, so the change is dropped rather than written elsewhere. */
export const rereadHere = (
  viewed: ListWhere,
  read: PlacedAnswer,
  now: ListWhere,
): ListsAnswer | null => (isFromHere(viewed, read) && isFromHere(read, now) ? read.answer : null);

/** Runs `run` with `setBusy` on until it settles, failed or not. */
export async function whileBusy<T>(
  setBusy: (busy: boolean) => void,
  run: () => Promise<T>,
): Promise<T> {
  setBusy(true);
  try {
    return await run();
  } finally {
    setBusy(false);
  }
}
