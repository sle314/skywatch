import { DuplicateListNameError } from "@/cities/city-lists";
import {
  type CheckedList,
  isSavedList,
  nameKey,
  readList,
  type SavedCityList,
  storedList,
} from "@/cities/list-validation";
import { errorMessage } from "@/shared/error-message";
import { isRecord, parseJson } from "@/shared/json";
import type { KeyStorage } from "@/shared/page-storage";

const HELD_KEY = "weather-saved-city-lists-held";
const UNREADABLE_KEY = `${HELD_KEY}-unreadable`;

/** Lists saved while the signed-in account couldn't be reached, by that account's fingerprint.
 * They are kept apart from this browser's own lists so nobody signed out, or signed in to
 * another account, on this browser ever sees or moves them. */
type HeldStore = Record<string, unknown>;

/** What is stored, empty when nothing is. A value that can't be read is set aside under its own
 * key (only the latest kept) and the store starts empty: left in place, it would refuse every
 * list saved while the account can't be reached, for good. */
function readStore(storage: KeyStorage): HeldStore {
  const stored = storage.getItem(HELD_KEY);
  if (stored === null) return {};
  const parsed = parseJson(stored);
  if (isRecord(parsed) && !Array.isArray(parsed)) return parsed;
  console.error("held_lists_unreadable", { length: stored.length });
  try {
    // Emptied first, so a full storage has room for the copy set aside.
    storage.setItem(HELD_KEY, "{}");
    storage.setItem(UNREADABLE_KEY, stored);
  } catch (error) {
    console.warn("held_lists_not_set_aside", {
      error: errorMessage(error),
    });
  }
  return {};
}

/** The readable lists held for `account`, each beside its entry as stored. */
function heldEntries(store: HeldStore, account: string) {
  const entries = Object.hasOwn(store, account) ? store[account] : [];
  if (!Array.isArray(entries)) return [];
  return entries.filter(isSavedList).map((entry) => ({ entry, list: readList(entry) }));
}

const listsIn = (store: HeldStore, account: string): SavedCityList[] =>
  heldEntries(store, account).map(({ list }) => list);

/** The lists held here for `account` (its fingerprint). */
export function heldLists(storage: KeyStorage, account: string): SavedCityList[] {
  return listsIn(readStore(storage), account);
}

function changeHeld(
  storage: KeyStorage,
  account: string,
  change: (lists: SavedCityList[]) => SavedCityList[],
): SavedCityList[] {
  const store = readStore(storage);
  const held = heldEntries(store, account);
  const lists = change(held.map(({ list }) => list));
  // A list the change left as it was is written back as stored, so settings reading dropped (from
  // a newer version) stay.
  const kept = lists.map((list) => held.find((each) => each.list === list)?.entry ?? list);
  const others = Object.fromEntries(Object.entries(store).filter(([key]) => key !== account));
  storage.setItem(
    HELD_KEY,
    JSON.stringify(kept.length > 0 ? { ...others, [account]: kept } : others),
  );
  return lists;
}

/** Holds the new `list` for `account`, answering its held lists. Throws
 * `DuplicateListNameError` when another of them has its name, or the browser's error when it
 * refuses. */
export function holdList(storage: KeyStorage, account: string, list: CheckedList): SavedCityList[] {
  return changeHeld(storage, account, (lists) => {
    if (lists.some((held) => nameKey(held.name) === nameKey(list.name))) {
      throw new DuplicateListNameError();
    }
    return [...lists, storedList(list, undefined)];
  });
}

/** Drops the list with `id` from those held for `account`, answering the rest; throws as
 * `holdList` does. */
export function dropHeld(storage: KeyStorage, account: string, id: string): SavedCityList[] {
  return changeHeld(storage, account, (lists) => lists.filter((list) => list.id !== id));
}
