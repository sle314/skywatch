import type { CheckedList, SavedCityList } from "@/cities/list-validation";

/** Why a store refused: the list fails `checkedList`, another list has the name (by `nameKey`),
 * the owner holds `MAX_LISTS` already, or the store can't be reached. */
export type ListStoreError = "invalid" | "duplicate" | "tooMany" | "unavailable";

/** The owner's lists, in the order they were first saved, or why the call failed. */
export type ListsResult =
  | { ok: true; lists: SavedCityList[] }
  | { ok: false; error: ListStoreError };

/** Where an account's saved lists are kept. Every call is scoped to `owner`: another owner's
 * lists can't be read, replaced or deleted through it. `save` runs `checkedList` itself and
 * stores the copy it makes, as the `CheckedList` type alone can be forged by a spread. */
export interface ListStore {
  all(owner: string): Promise<ListsResult>;
  /** Adds the list at the end, or replaces the one with its id in place. */
  save(owner: string, list: CheckedList): Promise<ListsResult>;
  /** Deletes the list with `id`; one that isn't there leaves the lists as they are. */
  remove(owner: string, id: string): Promise<ListsResult>;
}
