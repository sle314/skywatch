import type { ListStore, ListsResult } from "@/accounts/list-store";
import type { SavedCityList } from "@/cities/list-validation";
import { checkedList, MAX_LISTS, nameKey, storedList } from "@/cities/list-validation";

/** An in-memory `ListStore` for tests, which can be made unreachable to test that path. */
export interface MemoryListStore extends ListStore {
  setUnavailable(unavailable: boolean): void;
}

const UNAVAILABLE: ListsResult = { ok: false, error: "unavailable" };

export function memoryListStore(): MemoryListStore {
  const owners = new Map<string, SavedCityList[]>();
  let unavailable = false;

  const listsOf = (owner: string) => owners.get(owner) ?? [];
  // Copies out, and `save` stores `checkedList`'s copy, as a database would, so a caller's
  // later change to a list never reaches the store.
  const answer = (owner: string): ListsResult => ({
    ok: true,
    lists: structuredClone(listsOf(owner)),
  });

  return {
    setUnavailable(next) {
      unavailable = next;
    },
    async all(owner) {
      return unavailable ? UNAVAILABLE : answer(owner);
    },
    async save(owner, input) {
      if (unavailable) return UNAVAILABLE;
      const checked = checkedList(input);
      if (!checked.ok) return { ok: false, error: "invalid" };
      const lists = listsOf(owner);
      const list = storedList(
        checked.list,
        lists.find((entry) => entry.id === checked.list.id)?.route,
      );
      const key = nameKey(list.name);
      if (lists.some((entry) => entry.id !== list.id && nameKey(entry.name) === key)) {
        return { ok: false, error: "duplicate" };
      }
      const replaced = lists.some((entry) => entry.id === list.id);
      if (!replaced && lists.length >= MAX_LISTS) return { ok: false, error: "tooMany" };
      owners.set(
        owner,
        replaced ? lists.map((entry) => (entry.id === list.id ? list : entry)) : [...lists, list],
      );
      return answer(owner);
    },
    async remove(owner, id) {
      if (unavailable) return UNAVAILABLE;
      owners.set(
        owner,
        listsOf(owner).filter((entry) => entry.id !== id),
      );
      return answer(owner);
    },
  };
}
