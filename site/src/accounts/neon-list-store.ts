import "server-only";
import type { Db, Row } from "@/accounts/db";
import {
  DELETE_LIST,
  LOCK_OWNER,
  SELECT_LISTS,
  UNIQUE_VIOLATION,
  UPSERT_LIST,
} from "@/accounts/list-sql";
import type { ListStore, ListsResult } from "@/accounts/list-store";
import { neonDb } from "@/accounts/neon-db";
import {
  checkedList,
  isSavedList,
  MAX_LISTS,
  nameKey,
  readList,
  type SavedCityList,
} from "@/cities/list-validation";
import { errorMessage } from "@/shared/error-message";
import { isRecord } from "@/shared/json";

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
  const code = isRecord(error) && typeof error.code === "string" ? error.code : null;
  if (code === UNIQUE_VIOLATION) return { ok: false, error: "duplicate" };
  const reason = errorMessage(error);
  // With a code Postgres refused the statement, a bug; without one it couldn't be reached.
  if (code) console.error("city_list_store_failed", { action, code, error: reason });
  else console.warn("city_list_store_unreachable", { action, error: reason });
  return UNAVAILABLE;
}

/** A `ListStore` over any `Db` running Postgres' SQL; `neonListStore` gives it Neon's. */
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

/** The account lists' store on Neon, or null when no database is configured. */
export function neonListStore(env: { DATABASE_URL?: string }): ListStore | null {
  return env.DATABASE_URL ? sqlListStore(neonDb(env.DATABASE_URL)) : null;
}
