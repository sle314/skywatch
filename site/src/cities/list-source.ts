import type { AccountListsAnswer } from "@/accounts/account-lists";
import {
  accountLists,
  deleteAccountList,
  moveBrowserList,
  saveAccountList,
} from "@/accounts/list-actions";
import { listContent } from "@/accounts/merge-lists";
import { type SignedIn, type SignedInStore, signedInStore } from "@/accounts/signed-in-store";
import {
  type CityListDraft,
  type CityStorage,
  DuplicateListNameError,
  deleteCityList,
  InvalidListError,
  ListTooLongError,
  loadSavedCityLists,
  SavedListsUnreadableError,
  saveCityList,
} from "@/cities/city-lists";
import { dropHeld, heldLists, holdList } from "@/cities/held-lists";
import { type CheckedList, checkedList, type SavedCityList } from "@/cities/list-validation";
import { pageStorage } from "@/shared/page-storage";

/** Where saved lists are read and written: not known until the header says whether someone is
 * signed in, then the account when signed in, else this browser. */
export type ListPlace = "unknown" | "browser" | "account";

/** Where lists are kept and, in an account, which one (its fingerprint, null elsewhere). */
export type ListWhere = { place: ListPlace; account: string | null };

/** Why reading or changing lists failed, in the browser or the account. */
export type ListError =
  | "duplicate"
  | "tooLong"
  | "invalid"
  | "tooMany"
  | "unavailable"
  | "rateLimited"
  | "signedOut"
  | "unreadable"
  | "storageFailed";

/** A list held in this browser that a read moved into the account, by its `name` and the name
 * the account holds it `as`, which differs when that name was taken there. */
export type MovedList = { name: string; as: string };

/** A list held in this browser that a move left held, by its `id` (to remove it) and `name`,
 * with why. */
export type NotMovedList = { id: string; name: string; error: ListError };

/** What moving the held lists into the account did. */
export type HeldMoveReport = { moved: MovedList[]; notMoved: NotMovedList[] };

/** The lists after a call, or why it failed. Signed in, `heldHere` says the account couldn't be
 * reached, so `lists` are those held in this browser for it, where a new list was kept for now.
 * After a move of the held lists, the read that made it or the next one carries its report. */
export type ListsAnswer =
  | ({ ok: true; lists: SavedCityList[]; heldHere?: true } & Partial<HeldMoveReport>)
  | { ok: false; error: ListError };

/** The list actions, as the server exports them; tests hand in fakes. Each write names the
 * account the page shows, by its fingerprint, which the server refuses to act past. */
export interface AccountListActions {
  accountLists: () => Promise<AccountListsAnswer>;
  saveAccountList: (list: unknown, account: unknown) => Promise<AccountListsAnswer>;
  deleteAccountList: (id: unknown, account: unknown) => Promise<AccountListsAnswer>;
  moveBrowserList: (list: unknown, account: unknown) => Promise<AccountListsAnswer>;
}

/** What moving the browser's lists into the account did: the account's lists after the last
 * one moved (null when none did), and each list left in the browser with the reason. */
export interface MoveOutcome {
  moved: number;
  lists: SavedCityList[] | null;
  refused: { list: SavedCityList; error: ListError }[];
}

export const listPlace = (signedIn: SignedIn): ListPlace => {
  if (signedIn === "unknown") return "unknown";
  return signedIn === "signedIn" ? "account" : "browser";
};

// By content alone, as the account takes a list: a copy only renamed would count as moved anyway.
const sameList = (stored: SavedCityList | undefined, moved: SavedCityList) =>
  stored !== undefined && listContent(stored) === listContent(moved);

/** The name the account holds `moved` under, found by content as a move may rename it. */
const nameInAccount = (lists: SavedCityList[], moved: SavedCityList): string =>
  lists.find((list) => sameList(list, moved))?.name ?? moved.name;

/** Errors after which the next list would fail the same way, so a move stops there: a full
 * account refuses the next new list too, and trying would only spend the hour's writes. */
const STOPS_MOVE: ReadonlySet<ListError> = new Set([
  "signedOut",
  "unavailable",
  "rateLimited",
  "tooMany",
]);

/** Before the header says where lists are kept, nothing is read or written anywhere: guessing
 * the browser could put a signed-in visitor's list there. */
const PLACE_UNKNOWN: ListsAnswer = { ok: false, error: "unavailable" };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A new list id, or null (logged) where the browser has none: `crypto.randomUUID` exists only
 * on secure origins, so a plain-http address on a local network lacks it. */
export function newListId(): string | null {
  try {
    return crypto.randomUUID();
  } catch (error) {
    console.warn("list_id_failed", { error: message(error) });
    return null;
  }
}

/** What a browser write's thrown error means; the unexpected ones are logged. */
export function browserWriteError(error: unknown): ListError {
  if (error instanceof DuplicateListNameError) return "duplicate";
  if (error instanceof ListTooLongError) return "tooLong";
  console.warn("city_list_write_failed", { error: message(error) });
  if (error instanceof InvalidListError) return "invalid";
  return error instanceof SavedListsUnreadableError ? "unreadable" : "storageFailed";
}

/** What an account call's answer means to a page signed in as `account` when it made the call.
 * Signed out, or for another account (one signed in since in another tab), it is `signedOut`:
 * the page would otherwise act on one account while showing another. */
export function accountAnswer(answer: AccountListsAnswer, account: string | null): ListsAnswer {
  if (!answer.signedIn || answer.account !== account) return { ok: false, error: "signedOut" };
  return answer.ok ? { ok: true, lists: answer.lists } : { ok: false, error: answer.error };
}

/** Reads and writes saved lists wherever `signedIn` says they are kept. Signed in, every call
 * goes to the account; only when it can't be reached is a new list held in this browser for that
 * account (`held-lists.ts`), apart from the browser's own lists, and the next read that reaches
 * the account moves the held lists into it. Any other failure, an update or delete it can't be
 * reached for too, is answered as one: lists in the browser from before signing in stay there
 * until the visitor moves them. */
export function createListSource(
  actions: AccountListActions,
  signedIn: Pick<SignedInStore, "getSnapshot" | "account" | "expire">,
  storage: () => CityStorage | null,
) {
  const place = () => listPlace(signedIn.getSnapshot());

  async function call(
    request: (account: string | null) => Promise<AccountListsAnswer>,
  ): Promise<ListsAnswer> {
    const account = signedIn.account();
    let answer: AccountListsAnswer;
    try {
      answer = await request(account);
    } catch (error) {
      // Offline, or a page left open across a deploy whose actions are gone.
      console.warn("account_list_call_failed", { error: message(error) });
      return { ok: false, error: "unavailable" };
    }
    const result = accountAnswer(answer, account);
    if (!result.ok && result.error === "signedOut") signedIn.expire();
    return result;
  }

  function writeBrowser(change: (target: CityStorage) => SavedCityList[]): ListsAnswer {
    try {
      // Blocked storage reads as unreadable, as it does when the lists are read.
      const target = storage();
      if (!target) throw new SavedListsUnreadableError();
      return { ok: true, lists: change(target) };
    } catch (error) {
      return { ok: false, error: browserWriteError(error) };
    }
  }

  /** The lists kept in this browser, or null when they can't be read. */
  function browserLists(): SavedCityList[] | null {
    const target = storage();
    return target && loadSavedCityLists(target);
  }

  /** The lists held here for the account signed in, answered in place of its own while it
   * can't be reached. */
  function heldAnswer(): ListsAnswer {
    const target = storage();
    const account = signedIn.account();
    if (!target || !account) return { ok: false, error: "unavailable" };
    return { ok: true, lists: heldLists(target, account), heldHere: true };
  }

  /** Holds the new `list` in this browser for `account` (the one signed in when the save was
   * asked), as it couldn't be reached. A list the browser can't take answers the account's
   * failure, but for a name already held, which the visitor can change. */
  function hold(list: CheckedList, account: string | null): ListsAnswer {
    const target = storage();
    if (!target || !account) return { ok: false, error: "unavailable" };
    try {
      return { ok: true, lists: holdList(target, account, list), heldHere: true };
    } catch (error) {
      const failure = browserWriteError(error);
      return { ok: false, error: failure === "duplicate" ? "duplicate" : "unavailable" };
    }
  }

  /** Moves `list` into the account, checked first, as an older list past a limit set later is
   * refused with no call. */
  async function moveIn(list: SavedCityList): Promise<ListsAnswer> {
    const checked = checkedList(list);
    if (!checked.ok) return { ok: false, error: checked.problem };
    return call((account) => actions.moveBrowserList(checked.list, account));
  }

  // What moving the held lists did, until a read hands it on: a move made on page load is told
  // the next time the lists are shown.
  let moveReport: HeldMoveReport | null = null;

  /** `answer` with the last move's report, which is then cleared. */
  function withMoveReport(answer: ListsAnswer): ListsAnswer {
    if (!answer.ok || moveReport === null) return answer;
    const report = moveReport;
    moveReport = null;
    return { ...answer, ...report };
  }

  /** Moves the lists held here for the signed-in account into it, after a read found it
   * reachable with `lists`; a refused list stays held for the next read. */
  async function moveHeld(lists: SavedCityList[]): Promise<ListsAnswer> {
    const target = storage();
    const account = signedIn.account();
    if (!target || !account) return { ok: true, lists };
    const held = heldLists(target, account);
    if (held.length === 0) return { ok: true, lists };
    let current = lists;
    const moved: MovedList[] = [];
    const notMoved: NotMovedList[] = [];
    for (const { id } of held) {
      // Read again at its turn: another tab may have moved or dropped it meanwhile.
      const list = heldLists(target, account).find((each) => each.id === id);
      if (!list) continue;
      const answer = await moveIn(list);
      if (!answer.ok) {
        console.warn("held_list_not_moved", { error: answer.error });
        notMoved.push({ id: list.id, name: list.name, error: answer.error });
        if (STOPS_MOVE.has(answer.error)) break;
        continue;
      }
      current = answer.lists;
      moved.push({ name: list.name, as: nameInAccount(answer.lists, list) });
      dropMoved(target, account, list.id);
    }
    // Lists moved by a move not yet reported stay named; what is still held is as found now.
    moveReport = { moved: [...(moveReport?.moved ?? []), ...moved], notMoved };
    return { ok: true, lists: current };
  }

  /** Moves the browser's list with `list`'s id as stored now, so an edit made in another tab since
   * `list` was read is what moves; null when it is gone from the browser. */
  async function move(list: SavedCityList): Promise<ListsAnswer | null> {
    const stored = browserLists();
    if (stored === null) return { ok: false, error: "unreadable" };
    const current = stored.find((each) => each.id === list.id);
    if (!current) return null;
    const answer = await moveIn(current);
    if (answer.ok) clearMoved(current);
    return answer;
  }

  /** Moves each of `lists` into the account as this browser holds it when its turn comes, one
   * call each, clearing it from the browser once the account holds it unless it changed
   * meanwhile; a refused list stays with its reason. */
  async function moveAll(lists: SavedCityList[]): Promise<MoveOutcome> {
    const outcome: MoveOutcome = { moved: 0, lists: null, refused: [] };
    for (const list of lists) {
      const answer = await move(list);
      // Deleted in another tab meanwhile: nothing to move.
      if (answer === null) continue;
      if (answer.ok) {
        outcome.moved += 1;
        outcome.lists = answer.lists;
        continue;
      }
      outcome.refused.push({ list, error: answer.error });
      if (STOPS_MOVE.has(answer.error)) break;
    }
    return outcome;
  }

  /** Clears a moved list from this browser, unless another tab changed it during the move: that
   * change stays, to move on the next try. */
  function clearMoved(moved: SavedCityList): void {
    const cleared = writeBrowser((target) => {
      const lists = loadSavedCityLists(target) ?? [];
      const stored = lists.find((each) => each.id === moved.id);
      return sameList(stored, moved) ? deleteCityList(target, moved.id) : lists;
    });
    // Left behind, it is counted as moved on the next try, as the account holds its content.
    if (!cleared.ok) console.warn("moved_list_not_cleared", { error: cleared.error });
  }

  function dropMoved(target: CityStorage, account: string, id: string): void {
    try {
      dropHeld(target, account, id);
    } catch (error) {
      // Left behind, it is counted as moved on the next try, as the account holds its content.
      console.warn("moved_list_not_cleared", { error: message(error) });
    }
  }

  // Shared by reads made at once (the page's own move and an opening dialog), so a held list is
  // moved once.
  let reading: Promise<ListsAnswer> | null = null;

  function readAccount(): Promise<ListsAnswer> {
    reading ??= (async () => {
      const answer = await call(() => actions.accountLists());
      if (!answer.ok) return answer.error === "unavailable" ? heldAnswer() : answer;
      return moveHeld(answer.lists);
    })().finally(() => {
      reading = null;
    });
    return reading;
  }

  let movedOnLoad = false;

  return {
    place,
    where: (): ListWhere => ({ place: place(), account: signedIn.account() }),
    browserLists,

    /** The browser's lists at once; the account's through a call. `withReport` (the Lists page
     * alone) takes the report of a move of held lists not yet shown; a plain read leaves it. */
    async read({ withReport = false }: { withReport?: boolean } = {}): Promise<ListsAnswer> {
      if (place() === "unknown") return PLACE_UNKNOWN;
      if (place() === "account") {
        const answer = await readAccount();
        return withReport ? withMoveReport(answer) : answer;
      }
      const lists = browserLists();
      return lists ? { ok: true, lists } : { ok: false, error: "unreadable" };
    },

    /** Saves `draft` as a new list, under `id` when the caller needs to find it in the answer
     * (a fresh one, never an existing list's: kept in this browser, it would replace that); a
     * null `id`, where the browser can't make one, is answered as a failed save. */
    async create(draft: CityListDraft, id = newListId()): Promise<ListsAnswer> {
      if (place() === "unknown") return PLACE_UNKNOWN;
      if (id === null) {
        return { ok: false, error: place() === "browser" ? "storageFailed" : "unavailable" };
      }
      if (place() === "browser") return writeBrowser((target) => saveCityList(target, draft, id));
      // Checked here too, so a refusal needs no call.
      const checked = checkedList({ ...draft, id });
      if (!checked.ok) return { ok: false, error: checked.problem };
      const account = signedIn.account();
      const answer = await call((current) => actions.saveAccountList(checked.list, current));
      if (!answer.ok && answer.error === "unavailable") return hold(checked.list, account);
      return answer;
    },

    /** Saves `draft` as the list with `id`. Signed in, an account that can't be reached refuses
     * it: kept here, it would come back beside the account's copy, not in place of it. */
    async update(draft: CityListDraft, id: string): Promise<ListsAnswer> {
      if (place() === "unknown") return PLACE_UNKNOWN;
      if (place() === "browser") return writeBrowser((target) => saveCityList(target, draft, id));
      // Checked here too, so a refusal needs no call.
      const checked = checkedList({ ...draft, id });
      if (!checked.ok) return { ok: false, error: checked.problem };
      return call((account) => actions.saveAccountList(checked.list, account));
    },

    async remove(id: string): Promise<ListsAnswer> {
      if (place() === "unknown") return PLACE_UNKNOWN;
      if (place() === "browser") return writeBrowser((target) => deleteCityList(target, id));
      return call((account) => actions.deleteAccountList(id, account));
    },

    /** Drops the list with `id` from those held here for the account signed in, which is all
     * that can change while it can't be reached. */
    removeHeld(id: string): ListsAnswer {
      const target = storage();
      const account = signedIn.account();
      if (!target || !account) return { ok: false, error: "unavailable" };
      try {
        return { ok: true, lists: dropHeld(target, account, id), heldHere: true };
      } catch (error) {
        return { ok: false, error: browserWriteError(error) };
      }
    },

    /** Once per page load, signed in, moves the lists held here for the account into it, so one
     * saved from any view moves without a dialog being opened; no call when none are held. */
    async moveHeldOnLoad(): Promise<void> {
      if (movedOnLoad || place() !== "account") return;
      movedOnLoad = true;
      const target = storage();
      const account = signedIn.account();
      if (!target || !account || heldLists(target, account).length === 0) return;
      await readAccount();
    },

    moveAll,
  };
}

export type ListSource = ReturnType<typeof createListSource>;

export const listSource = createListSource(
  { accountLists, saveAccountList, deleteAccountList, moveBrowserList },
  signedInStore,
  pageStorage,
);
