import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, Row, Statement } from "@/accounts/db";
import { sqlRouteComparisonStore } from "@/accounts/neon-route-comparison-store";
import {
  DELETE_COMPARISON,
  DELETE_COMPARISON_AT,
  INSERT_COMPARISON,
  SELECT_COMPARISON,
  UPDATE_COMPARISON,
  UPSERT_COMPARISON,
} from "@/accounts/route-comparison-sql";

const OSLO = "Oslo,Norway,59.9,10.7";
const kept = (trip: string) =>
  new URLSearchParams([
    ["with", trip],
    ["at", "0"],
  ]).toString();
const value = kept(new URLSearchParams({ from: OSLO }).toString());
const REVISION = "6f1c1a52-0000-4000-8000-000000000000";
const SEEN = "0b9f2c11-0000-4000-8000-000000000000";

/** A `Db` that records each statement and answers from `answer`, or throws what `fail` gives. */
function fakeDb(answer: (statement: Statement) => Row[] = () => [], fail?: () => unknown) {
  const queries: Statement[] = [];
  const run = (statement: Statement) => {
    queries.push(statement);
    if (fail) throw fail();
    return answer(statement);
  };
  const db: Db = {
    async query(text, params) {
      return run({ text, params });
    },
    async transaction(statements) {
      return statements.map(run);
    },
  };
  return { db, queries };
}

const row = (stored: string) => ({ comparison: stored, revision: REVISION });

const dbError = (message: string, code?: string) => Object.assign(new Error(message), { code });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sql route comparison store", () => {
  it("reads the owner's comparison, its revision as text", async () => {
    const { db, queries } = fakeDb(() => [row(value)]);
    expect(await sqlRouteComparisonStore(db).get("alice")).toEqual({
      ok: true,
      comparison: { comparison: value, revision: REVISION },
    });
    expect(queries).toEqual([{ text: SELECT_COMPARISON, params: ["alice"] }]);
    expect(SELECT_COMPARISON).toContain("revision::text as revision");
    expect(SELECT_COMPARISON).toContain("where owner = $1::text");
  });

  it("answers no comparison when there is no row", async () => {
    expect(await sqlRouteComparisonStore(fakeDb().db).get("alice")).toEqual({
      ok: true,
      comparison: null,
    });
  });

  it("answers a row that doesn't read as a comparison as none, warned", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const unreadable = fakeDb(() => [row("spacing=75")]);
    expect(await sqlRouteComparisonStore(unreadable.db).get("alice")).toEqual({
      ok: true,
      comparison: null,
    });
    expect(warn).toHaveBeenCalledWith("route_comparison_row_unreadable", {});
  });

  it("saves a comparison just chosen as `checkedComparison` rebuilds it over any stored, every parameter cast", async () => {
    const { db, queries } = fakeDb(() => [row(value)]);
    expect(
      await sqlRouteComparisonStore(db).save("alice", kept(`from=${OSLO}&zoom=3`), "replace"),
    ).toEqual({
      ok: true,
      comparison: { comparison: value, revision: REVISION },
    });
    expect(queries).toEqual([{ text: UPSERT_COMPARISON, params: ["alice", value] }]);
    expect(UPSERT_COMPARISON).toContain("($1::text, $2::text, gen_random_uuid(), now())");
    expect(UPSERT_COMPARISON).toContain("on conflict (owner) do update");
  });

  it("saves over the revision a save is based on, or as the first when none", async () => {
    const { db, queries } = fakeDb(() => [row(value)]);
    const store = sqlRouteComparisonStore(db);
    const saved = { ok: true, comparison: { comparison: value, revision: REVISION } };
    expect(await store.save("alice", value, { revision: SEEN })).toEqual(saved);
    expect(await store.save("alice", value, { revision: null })).toEqual(saved);
    expect(queries).toEqual([
      { text: UPDATE_COMPARISON, params: ["alice", value, SEEN] },
      { text: INSERT_COMPARISON, params: ["alice", value] },
    ]);
    expect(UPDATE_COMPARISON).toContain("where owner = $1::text and revision = $3::uuid");
    expect(INSERT_COMPARISON).toContain("on conflict (owner) do nothing");
  });

  it("reads the comparison again in a statement of its own when a save misses, answering a clash", async () => {
    const { db, queries } = fakeDb(({ text }) => (text === SELECT_COMPARISON ? [row(value)] : []));
    expect(await sqlRouteComparisonStore(db).save("alice", value, { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      comparison: { comparison: value, revision: REVISION },
    });
    expect(queries).toEqual([
      { text: UPDATE_COMPARISON, params: ["alice", value, SEEN] },
      { text: SELECT_COMPARISON, params: ["alice"] },
    ]);
    const gone = fakeDb();
    expect(await sqlRouteComparisonStore(gone.db).save("alice", value, { revision: SEEN })).toEqual(
      {
        ok: false,
        error: "clash",
        comparison: null,
      },
    );
  });

  it("saves based on none over a stored comparison it can't read, once, by its revision", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db, queries } = fakeDb(({ text }) =>
      text === SELECT_COMPARISON
        ? [row("spacing=75")]
        : text === UPDATE_COMPARISON
          ? [row(value)]
          : [],
    );
    expect(await sqlRouteComparisonStore(db).save("alice", value, { revision: null })).toEqual({
      ok: true,
      comparison: { comparison: value, revision: REVISION },
    });
    expect(queries.map(({ text }) => text)).toEqual([
      INSERT_COMPARISON,
      SELECT_COMPARISON,
      UPDATE_COMPARISON,
    ]);
    expect(queries[2]?.params).toEqual(["alice", value, REVISION]);

    // Changed again meanwhile: the clash answers what is held now.
    const raced = fakeDb(({ text }) => (text === SELECT_COMPARISON ? [row("spacing=75")] : []));
    expect(
      await sqlRouteComparisonStore(raced.db).save("alice", value, { revision: null }),
    ).toEqual({
      ok: false,
      error: "clash",
      comparison: null,
    });
    expect(raced.queries.map(({ text }) => text)).toEqual([
      INSERT_COMPARISON,
      SELECT_COMPARISON,
      UPDATE_COMPARISON,
      SELECT_COMPARISON,
    ]);
  });

  it("checks the value itself and makes no call for one it refuses", async () => {
    const { db, queries } = fakeDb();
    expect(
      await sqlRouteComparisonStore(db).save("alice", "spacing=75", { revision: SEEN }),
    ).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(queries).toEqual([]);
  });

  it("deletes the comparison a removal is based on, or any for a trip just chosen", async () => {
    const { db, queries } = fakeDb(({ text }) =>
      text === DELETE_COMPARISON_AT ? [{ revision: SEEN }] : [],
    );
    const store = sqlRouteComparisonStore(db);
    const deleted = { ok: true, comparison: null };
    expect(await store.remove("alice", { revision: SEEN })).toEqual(deleted);
    expect(await store.remove("alice", "replace")).toEqual(deleted);
    expect(queries).toEqual([
      { text: DELETE_COMPARISON_AT, params: ["alice", SEEN] },
      { text: DELETE_COMPARISON, params: ["alice"] },
    ]);
    expect(DELETE_COMPARISON_AT).toContain("where owner = $1::text and revision = $2::uuid");
    expect(DELETE_COMPARISON).toContain("where owner = $1::text");
  });

  it("answers a removal that misses with the comparison held now, or done when none is", async () => {
    const held = fakeDb(({ text }) => (text === SELECT_COMPARISON ? [row(value)] : []));
    expect(await sqlRouteComparisonStore(held.db).remove("alice", { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      comparison: { comparison: value, revision: REVISION },
    });
    expect(held.queries.map(({ text }) => text)).toEqual([DELETE_COMPARISON_AT, SELECT_COMPARISON]);
    const none = fakeDb();
    expect(await sqlRouteComparisonStore(none.db).remove("alice", { revision: null })).toEqual({
      ok: true,
      comparison: null,
    });
    expect(none.queries).toEqual([{ text: SELECT_COMPARISON, params: ["alice"] }]);
  });

  it("deletes a stored comparison it can't read on a removal, by its revision", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db, queries } = fakeDb(({ text, params }) =>
      text === SELECT_COMPARISON
        ? [row("spacing=75")]
        : text === DELETE_COMPARISON_AT && params[1] === REVISION
          ? [{ revision: REVISION }]
          : [],
    );
    expect(await sqlRouteComparisonStore(db).remove("alice", { revision: SEEN })).toEqual({
      ok: true,
      comparison: null,
    });
    expect(queries).toEqual([
      { text: DELETE_COMPARISON_AT, params: ["alice", SEEN] },
      { text: SELECT_COMPARISON, params: ["alice"] },
      { text: DELETE_COMPARISON_AT, params: ["alice", REVISION] },
    ]);

    // Changed again meanwhile: the clash answers what is held now.
    let reads = 0;
    const raced = fakeDb(({ text }) =>
      text === SELECT_COMPARISON ? [row(reads++ === 0 ? "spacing=75" : value)] : [],
    );
    expect(await sqlRouteComparisonStore(raced.db).remove("alice", { revision: null })).toEqual({
      ok: false,
      error: "clash",
      comparison: { comparison: value, revision: REVISION },
    });
    expect(raced.queries.map(({ text }) => text)).toEqual([
      SELECT_COMPARISON,
      DELETE_COMPARISON_AT,
      SELECT_COMPARISON,
    ]);
  });

  it("answers unavailable when the database can't be reached, logging no value", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db } = fakeDb(undefined, () => new Error("fetch failed"));
    const store = sqlRouteComparisonStore(db);
    const unavailable = { ok: false, error: "unavailable" };
    expect(await store.get("alice")).toEqual(unavailable);
    expect(await store.save("alice", value, "replace")).toEqual(unavailable);
    expect(await store.save("alice", value, { revision: SEEN })).toEqual(unavailable);
    expect(await store.remove("alice", "replace")).toEqual(unavailable);
    expect(await store.remove("alice", { revision: SEEN })).toEqual(unavailable);
    expect(warn).toHaveBeenCalledWith("route_comparison_store_unreachable", {
      action: "save",
      error: "fetch failed",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("Oslo");
  });

  it("answers unavailable, logged as an error, when Postgres refuses a statement", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { db } = fakeDb(undefined, () => dbError("relation does not exist", "42P01"));
    expect(await sqlRouteComparisonStore(db).save("alice", value, { revision: null })).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(error).toHaveBeenCalledWith("route_comparison_store_failed", {
      action: "save",
      code: "42P01",
      error: "relation does not exist",
    });
    expect(JSON.stringify(error.mock.calls)).not.toContain("Oslo");
  });

  it("answers unavailable, logged as an error, when a row comes back without its revision", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = sqlRouteComparisonStore(fakeDb(() => [{ comparison: value, revision: null }]).db);
    expect(await store.get("alice")).toEqual({ ok: false, error: "unavailable" });
    expect(error).toHaveBeenCalledWith("route_comparison_store_failed", {
      action: "get",
      code: "missing_columns",
      error: "route_comparison_row_columns",
    });
  });
});
