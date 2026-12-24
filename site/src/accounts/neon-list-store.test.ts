import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, Row, Statement } from "@/accounts/db";
import {
  DELETE_LIST,
  LOCK_OWNER,
  SELECT_LISTS,
  UNIQUE_VIOLATION,
  UPSERT_LIST,
} from "@/accounts/list-sql";
import { neonListStore, sqlListStore } from "@/accounts/neon-list-store";
import { checked } from "@/cities/checked-list.fixture";
import { MAX_LISTS } from "@/cities/list-validation";

const oslo = { id: "59.9-10.7", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
const trip = { id: "a", name: "Trip", cities: [oslo, { ...oslo, id: "x", day: 2 }] };
const row = (fields: Partial<Row> = {}): Row => ({
  id: "a",
  name: "Trip",
  cities: [oslo],
  start: null,
  ...fields,
});

/** A `Db` that records each call and answers from `answer`, or throws what `fail` gives. */
function fakeDb(answer: (statement: Statement) => Row[] = () => [], fail?: () => unknown) {
  const queries: Statement[] = [];
  const batches: Statement[][] = [];
  const db: Db = {
    async query(text, params) {
      queries.push({ text, params });
      if (fail) throw fail();
      return answer({ text, params });
    },
    async transaction(statements) {
      batches.push(statements);
      if (fail) throw fail();
      return statements.map(answer);
    },
  };
  return { db, queries, batches };
}

/** Answers every select with `rows` and the save with its id, as a save that went in. */
const saving =
  (rows: Row[]) =>
  ({ text, params }: Statement): Row[] =>
    text === UPSERT_LIST ? [{ id: params[1] }] : text === SELECT_LISTS ? rows : [];

/** An error shaped as the driver's `NeonDbError`. */
const dbError = (message: string, code?: string) => Object.assign(new Error(message), { code });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sql list store", () => {
  it("reads the owner's lists in saved order, `start` as text", async () => {
    const { db, queries } = fakeDb(() => [row(), row({ id: "b", name: "B", start: "2027-03-28" })]);
    expect(await sqlListStore(db).all("alice")).toEqual({
      ok: true,
      lists: [
        { id: "a", name: "Trip", cities: [oslo] },
        { id: "b", name: "B", cities: [oslo], start: "2027-03-28" },
      ],
    });
    expect(queries).toEqual([{ text: SELECT_LISTS, params: ["alice"] }]);
    expect(SELECT_LISTS).toContain("start::text as start");
    expect(SELECT_LISTS).toContain("order by position");
  });

  it("leaves out rows that don't read as lists, and bad days within them", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db } = fakeDb(() => [
      row({ cities: "not json" }),
      row({ id: "b", name: "" }),
      row({ id: "c", cities: [{ ...oslo, day: 500 }], start: "2027-02-30" }),
    ]);
    expect(await sqlListStore(db).all("alice")).toEqual({
      ok: true,
      lists: [{ id: "c", name: "Trip", cities: [oslo] }],
    });
    expect(console.warn).toHaveBeenCalledWith("city_list_row_unreadable", { id: "a" });
  });

  it("saves under the owner's lock in one batch, the lock first, and answers the lists", async () => {
    const saved = row({ cities: trip.cities, start: "2027-03-28" });
    const { db, queries, batches } = fakeDb(saving([saved]));
    const result = await sqlListStore(db).save("alice", checked({ ...trip, start: "2027-03-28" }));
    expect(result).toEqual({ ok: true, lists: [{ ...trip, start: "2027-03-28" }] });
    expect(queries).toEqual([]);
    expect(batches).toHaveLength(1);
    const [lock, upsert, select] = batches[0] ?? [];
    expect(lock).toEqual({ text: LOCK_OWNER, params: ["alice"] });
    expect(upsert?.text).toBe(UPSERT_LIST);
    expect(upsert?.params).toEqual([
      "alice",
      "a",
      "Trip",
      expect.any(String),
      "2027-03-28",
      MAX_LISTS,
      "trip",
      null,
      false,
    ]);
    expect(select).toEqual({ text: SELECT_LISTS, params: ["alice"] });
  });

  it("binds the places as JSON text, as the driver writes an array as a Postgres array", async () => {
    const { db, batches } = fakeDb(saving([row()]));
    await sqlListStore(db).save("alice", checked(trip));
    const cities = batches[0]?.[1]?.params[3];
    expect(typeof cities).toBe("string");
    expect(JSON.parse(String(cities))).toEqual(trip.cities);
    expect(batches[0]?.[1]?.params[4]).toBeNull();
  });

  it("binds the route settings as JSON text, and whether the save names them", async () => {
    const route = {
      address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
      stamp: "abc",
    };
    const paramsOf = async (list: unknown) => {
      const { db, batches } = fakeDb(saving([row()]));
      await sqlListStore(db).save("alice", checked(list));
      return batches[0]?.[1]?.params.slice(7);
    };
    const set = await paramsOf({ ...trip, route });
    expect(JSON.parse(String(set?.[0]))).toEqual(route);
    expect(set?.[1]).toBe(true);
    expect(await paramsOf({ ...trip, route: null })).toEqual([null, true]);
    expect(await paramsOf(trip)).toEqual([null, false]);
    expect(await paramsOf({ ...trip, route: undefined })).toEqual([null, false]);
  });

  it("reads a row's null route as a list without settings, and a readable one as its settings", async () => {
    const route = {
      address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
      stamp: "abc",
    };
    const { db } = fakeDb(() => [row({ route: null }), row({ id: "b", name: "B", route })]);
    expect(await sqlListStore(db).all("alice")).toEqual({
      ok: true,
      lists: [
        { id: "a", name: "Trip", cities: [oslo] },
        { id: "b", name: "B", cities: [oslo], route },
      ],
    });
  });

  it("binds the name's `nameKey`, not one the database folds", async () => {
    const { db, batches } = fakeDb(saving([row()]));
    await sqlListStore(db).save("alice", checked({ ...trip, name: "ΟΔΟΣ" }));
    expect(batches[0]?.[1]?.params[6]).toBe("οδος");
  });

  it("binds every statement to the owner", async () => {
    const { db, queries, batches } = fakeDb(saving([row()]));
    const store = sqlListStore(db);
    await store.all("alice");
    await store.save("alice", checked(trip));
    await store.remove("alice", "a");
    const statements = [...queries, ...batches.flat()];
    expect(statements).toHaveLength(6);
    for (const { text, params } of statements) {
      expect(text).toMatch(/owner = \$1::text|hashtext\(\$1::text\)/);
      expect(params[0]).toBe("alice");
    }
  });

  it("answers tooMany when the save gives no row back", async () => {
    const { db } = fakeDb((statement) => (statement.text === SELECT_LISTS ? [row()] : []));
    expect(await sqlListStore(db).save("alice", checked({ ...trip, id: "b" }))).toEqual({
      ok: false,
      error: "tooMany",
    });
  });

  it("checks the list itself and makes no call for one it refuses", async () => {
    const { db, queries, batches } = fakeDb();
    const forged = { ...checked(trip), name: "Trip\0" };
    expect(await sqlListStore(db).save("alice", forged)).toEqual({ ok: false, error: "invalid" });
    expect([...queries, ...batches]).toEqual([]);
  });

  it("answers duplicate when the name index refuses the save", async () => {
    const { db } = fakeDb(undefined, () =>
      dbError("duplicate key value violates unique constraint", UNIQUE_VIOLATION),
    );
    expect(await sqlListStore(db).save("alice", checked(trip))).toEqual({
      ok: false,
      error: "duplicate",
    });
  });

  it("answers unavailable when the database can't be reached or times out", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const unreachable = sqlListStore(
      fakeDb(undefined, () => dbError("Error connecting to database: fetch failed")).db,
    );
    const unavailable = { ok: false, error: "unavailable" };
    expect(await unreachable.all("alice")).toEqual(unavailable);
    expect(await unreachable.save("alice", checked(trip))).toEqual(unavailable);
    expect(await unreachable.remove("alice", "a")).toEqual(unavailable);
    const timedOut = sqlListStore(
      fakeDb(undefined, () =>
        dbError("Error connecting to database: TimeoutError: The operation was aborted"),
      ).db,
    );
    expect(await timedOut.all("alice")).toEqual(unavailable);
    expect(console.warn).toHaveBeenCalledWith("city_list_store_unreachable", {
      action: "all",
      error: "Error connecting to database: fetch failed",
    });
  });

  it("answers unavailable, logged as an error, when Postgres refuses a statement", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db } = fakeDb(undefined, () => dbError("relation does not exist", "42P01"));
    expect(await sqlListStore(db).all("alice")).toEqual({ ok: false, error: "unavailable" });
    expect(console.error).toHaveBeenCalledWith("city_list_store_failed", {
      action: "all",
      code: "42P01",
      error: "relation does not exist",
    });
  });

  it("deletes and reads back in one batch", async () => {
    const { db, batches } = fakeDb((statement) => (statement.text === SELECT_LISTS ? [row()] : []));
    expect(await sqlListStore(db).remove("alice", "b")).toEqual({
      ok: true,
      lists: [{ id: "a", name: "Trip", cities: [oslo] }],
    });
    expect(batches).toEqual([
      [
        { text: DELETE_LIST, params: ["alice", "b"] },
        { text: SELECT_LISTS, params: ["alice"] },
      ],
    ]);
  });
});

describe("neonListStore", () => {
  it("is null without a database address", () => {
    expect(neonListStore({})).toBeNull();
    expect(neonListStore({ DATABASE_URL: "" })).toBeNull();
    expect(neonListStore({ DATABASE_URL: "postgresql://user@db.example/lists" })).not.toBeNull();
  });
});
