import { type CityStorage, DuplicateListNameError } from "@/cities/city-lists";
import {
  type CheckedList,
  isSavedList,
  nameKey,
  readList,
  type SavedCityList,
} from "@/cities/list-validation";
import { isRecord, parseJson } from "@/shared/json";

const HELD_KEY = "weather-saved-city-lists-held";
const UNREADABLE_KEY = `${HELD_KEY}-unreadable`;

/** Lists saved while the signed-in account couldn't be reached, by that account's fingerprint.
 * They are kept apart from this browser's own lists so nobody signed out, or signed in to
 * another account, on this browser ever sees or moves them. */
type HeldStore = Record<string, unknown>;

/** What is stored, empty when nothing is. A value that can't be read is set aside under its own
 * key (only the latest kept) and the store starts empty: left in place, it would refuse every
 * list saved while the account can't be reached, for good. */
function readStore(storage: CityStorage): HeldStore {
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
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return {};
}

function listsIn(store: HeldStore, account: string): SavedCityList[] {
  const entries = Object.hasOwn(store, account) ? store[account] : [];
  return Array.isArray(entries) ? entries.filter(isSavedList).map(readList) : [];
}

/** The lists held here for `account` (its fingerprint). */
export function heldLists(storage: CityStorage, account: string): SavedCityList[] {
  return listsIn(readStore(storage), account);
}

function changeHeld(
  storage: CityStorage,
  account: string,
  change: (lists: SavedCityList[]) => SavedCityList[],
): SavedCityList[] {
  const store = readStore(storage);
  const lists = change(listsIn(store, account));
  const others = Object.fromEntries(Object.entries(store).filter(([key]) => key !== account));
  storage.setItem(
    HELD_KEY,
    JSON.stringify(lists.length > 0 ? { ...others, [account]: lists } : others),
  );
  return lists;
}

/** Holds the new `list` for `account`, answering its held lists. Throws
 * `DuplicateListNameError` when another of them has its name, or the browser's error when it
 * refuses. */
export function holdList(
  storage: CityStorage,
  account: string,
  list: CheckedList,
): SavedCityList[] {
  return changeHeld(storage, account, (lists) => {
    if (lists.some((held) => nameKey(held.name) === nameKey(list.name))) {
      throw new DuplicateListNameError();
    }
    return [...lists, list];
  });
}

/** Drops the list with `id` from those held for `account`, answering the rest; throws as
 * `holdList` does. */
export function dropHeld(storage: CityStorage, account: string, id: string): SavedCityList[] {
  return changeHeld(storage, account, (lists) => lists.filter((list) => list.id !== id));
}
