import "server-only";
import { type Db, logStoreFailure, pgErrorCode, type Row } from "@/accounts/db";
import {
  DELETE_LIST,
  LOCK_OWNER,
  SELECT_LISTS,
  UNIQUE_VIOLATION,
  UPSERT_LIST,
} from "@/accounts/list-sql";
import type { ListStore, ListsResult } from "@/accounts/list-store";
import {
  checkedList,
  isSavedList,
  MAX_LISTS,
  nameKey,
  readList,
  type SavedCityList,
} from "@/cities/list-validation";

const UNAVAILABLE: ListsResult = { ok: false, error: "unavailable" };

/** The lists of the rows that read as lists; any other row is left out with a warning. */
function listsOf(rows: Row[]): SavedCityList[] {
  const lists: SavedCityList[] = [];
  for (const { id, name, cities, start, route } of rows) {
    const dated = start === null ? { id, name, cities } : { id, name, cities, start };
    const list = route === null || route === undefined ? dated : { ...dated, route };
    if (isSavedList(list)) lists.push(readList(list));
    else console.warn("city_list_row_unreadable", { id: typeof id === "string" ? id : null });
  }
  return lists;
}

/** A failed call as the store's answer: a taken name is `duplicate`, anything else `unavailable`. */
function failure(action: string, error: unknown): ListsResult {
  if (pgErrorCode(error) === UNIQUE_VIOLATION) return { ok: false, error: "duplicate" };
  logStoreFailure(
    { failed: "city_list_store_failed", unreachable: "city_list_store_unreachable" },
    action,
    error,
  );
  return UNAVAILABLE;
}

/** A `ListStore` over any `Db` running Postgres' SQL. */
export function sqlListStore(db: Db): ListStore {
  return {
    async all(owner) {
      try {
        return { ok: true, lists: listsOf(await db.query(SELECT_LISTS, [owner])) };
      } catch (error) {
        return failure("all", error);
      }
    },
    async save(owner, input) {
      const checked = checkedList(input);
      if (!checked.ok) return { ok: false, error: "invalid" };
      const { id, name, cities, start, route } = checked.list;
      try {
        const [, saved, rows] = await db.transaction([
          { text: LOCK_OWNER, params: [owner] },
          {
            text: UPSERT_LIST,
            // The cities as JSON text: the driver would write a JS array as a Postgres array.
            params: [
              owner,
              id,
              name,
              JSON.stringify(cities),
              start ?? null,
              MAX_LISTS,
              nameKey(name),
              route ? JSON.stringify(route) : null,
              route !== undefined,
            ],
          },
          { text: SELECT_LISTS, params: [owner] },
        ]);
        if (!saved?.length) return { ok: false, error: "tooMany" };
        return { ok: true, lists: listsOf(rows ?? []) };
      } catch (error) {
        return failure("save", error);
      }
    },
    async remove(owner, id) {
      try {
        const [, rows] = await db.transaction([
          { text: DELETE_LIST, params: [owner, id] },
          { text: SELECT_LISTS, params: [owner] },
        ]);
        return { ok: true, lists: listsOf(rows ?? []) };
      } catch (error) {
        return failure("remove", error);
      }
    },
  };
}
