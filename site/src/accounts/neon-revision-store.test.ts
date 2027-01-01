import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, Row, Statement } from "@/accounts/db";
import { sqlRevisionStore } from "@/accounts/neon-revision-store";
import { ROUTE_COMPARISON, ROUTE_DRAFT } from "@/accounts/revision-kinds";
import { revisionStatements } from "@/accounts/revision-sql";

const sqlRouteDraftStore = (db: Db) => sqlRevisionStore(db, ROUTE_DRAFT);
const {
  select: SELECT_DRAFT,
  upsert: UPSERT_DRAFT,
  insert: INSERT_DRAFT,
  update: UPDATE_DRAFT,
  delete: DELETE_DRAFT,
  deleteAt: DELETE_DRAFT_AT,
} = revisionStatements(ROUTE_DRAFT);

const OSLO = "Oslo,Norway,59.9,10.7";
const address = new URLSearchParams({ from: OSLO }).toString();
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

const row = (stored: string) => ({ value: stored, revision: REVISION });

const dbError = (message: string, code?: string) => Object.assign(new Error(message), { code });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sql revision store", () => {
  it("reads the owner's draft, its revision as text", async () => {
    const { db, queries } = fakeDb(() => [row(address)]);
    expect(await sqlRouteDraftStore(db).get("alice")).toEqual({
      ok: true,
      held: { value: address, revision: REVISION },
    });
    expect(queries).toEqual([{ text: SELECT_DRAFT, params: ["alice"] }]);
  });

  it("answers no draft when there is no row", async () => {
    expect(await sqlRouteDraftStore(fakeDb().db).get("alice")).toEqual({ ok: true, held: null });
  });

  it("answers a row that doesn't read as a draft as none, warned", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const unreadable = fakeDb(() => [row("spacing=75")]);
    expect(await sqlRouteDraftStore(unreadable.db).get("alice")).toEqual({ ok: true, held: null });
    expect(warn).toHaveBeenCalledWith("route_draft_row_unreadable", {});
  });

  it("saves a trip just chosen as `tripQuery` writes it over any stored, every parameter cast", async () => {
    const { db, queries } = fakeDb(() => [row(address)]);
    expect(await sqlRouteDraftStore(db).save("alice", `from=${OSLO}&zoom=3`, "replace")).toEqual({
      ok: true,
      held: { value: address, revision: REVISION },
    });
    expect(queries).toEqual([{ text: UPSERT_DRAFT, params: ["alice", address] }]);
  });

  it("saves over the revision a save is based on, or as the first when none", async () => {
    const { db, queries } = fakeDb(() => [row(address)]);
    const store = sqlRouteDraftStore(db);
    const saved = { ok: true, held: { value: address, revision: REVISION } };
    expect(await store.save("alice", address, { revision: SEEN })).toEqual(saved);
    expect(await store.save("alice", address, { revision: null })).toEqual(saved);
    expect(queries).toEqual([
      { text: UPDATE_DRAFT, params: ["alice", address, SEEN] },
      { text: INSERT_DRAFT, params: ["alice", address] },
    ]);
  });

  it("reads the draft again in a statement of its own when a save misses, answering a clash", async () => {
    const { db, queries } = fakeDb(({ text }) => (text === SELECT_DRAFT ? [row(address)] : []));
    expect(await sqlRouteDraftStore(db).save("alice", address, { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      held: { value: address, revision: REVISION },
    });
    expect(queries).toEqual([
      { text: UPDATE_DRAFT, params: ["alice", address, SEEN] },
      { text: SELECT_DRAFT, params: ["alice"] },
    ]);
    const gone = fakeDb();
    expect(await sqlRouteDraftStore(gone.db).save("alice", address, { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      held: null,
    });
  });

  it("saves based on none over a stored draft it can't read, once, by its revision", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db, queries } = fakeDb(({ text }) =>
      text === SELECT_DRAFT ? [row("spacing=75")] : text === UPDATE_DRAFT ? [row(address)] : [],
    );
    expect(await sqlRouteDraftStore(db).save("alice", address, { revision: null })).toEqual({
      ok: true,
      held: { value: address, revision: REVISION },
    });
    expect(queries.map(({ text }) => text)).toEqual([INSERT_DRAFT, SELECT_DRAFT, UPDATE_DRAFT]);
    expect(queries[2]?.params).toEqual(["alice", address, REVISION]);

    // Changed again meanwhile: the clash answers what is held now.
    const raced = fakeDb(({ text }) => (text === SELECT_DRAFT ? [row("spacing=75")] : []));
    expect(await sqlRouteDraftStore(raced.db).save("alice", address, { revision: null })).toEqual({
      ok: false,
      error: "clash",
      held: null,
    });
    expect(raced.queries.map(({ text }) => text)).toEqual([
      INSERT_DRAFT,
      SELECT_DRAFT,
      UPDATE_DRAFT,
      SELECT_DRAFT,
    ]);
  });

  it("checks the address itself and makes no call for one it refuses", async () => {
    const { db, queries } = fakeDb();
    expect(await sqlRouteDraftStore(db).save("alice", "spacing=75", { revision: SEEN })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(queries).toEqual([]);
  });

  it("deletes the draft a removal is based on, or any for a trip just chosen", async () => {
    const { db, queries } = fakeDb(({ text }) =>
      text === DELETE_DRAFT_AT ? [{ revision: SEEN }] : [],
    );
    const store = sqlRouteDraftStore(db);
    const deleted = { ok: true, held: null };
    expect(await store.remove("alice", { revision: SEEN })).toEqual(deleted);
    expect(await store.remove("alice", "replace")).toEqual(deleted);
    expect(queries).toEqual([
      { text: DELETE_DRAFT_AT, params: ["alice", SEEN] },
      { text: DELETE_DRAFT, params: ["alice"] },
    ]);
  });

  it("answers a removal that misses with the draft held now, or done when none is", async () => {
    const held = fakeDb(({ text }) => (text === SELECT_DRAFT ? [row(address)] : []));
    expect(await sqlRouteDraftStore(held.db).remove("alice", { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      held: { value: address, revision: REVISION },
    });
    expect(held.queries.map(({ text }) => text)).toEqual([DELETE_DRAFT_AT, SELECT_DRAFT]);
    const none = fakeDb();
    expect(await sqlRouteDraftStore(none.db).remove("alice", { revision: null })).toEqual({
      ok: true,
      held: null,
    });
    expect(none.queries).toEqual([{ text: SELECT_DRAFT, params: ["alice"] }]);
  });

  it("deletes a stored draft it can't read on a removal, by its revision", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db, queries } = fakeDb(({ text, params }) =>
      text === SELECT_DRAFT
        ? [row("spacing=75")]
        : text === DELETE_DRAFT_AT && params[1] === REVISION
          ? [{ revision: REVISION }]
          : [],
    );
    expect(await sqlRouteDraftStore(db).remove("alice", { revision: SEEN })).toEqual({
      ok: true,
      held: null,
    });
    expect(queries).toEqual([
      { text: DELETE_DRAFT_AT, params: ["alice", SEEN] },
      { text: SELECT_DRAFT, params: ["alice"] },
      { text: DELETE_DRAFT_AT, params: ["alice", REVISION] },
    ]);

    // Changed again meanwhile: the clash answers what is held now.
    let reads = 0;
    const raced = fakeDb(({ text }) =>
      text === SELECT_DRAFT ? [row(reads++ === 0 ? "spacing=75" : address)] : [],
    );
    expect(await sqlRouteDraftStore(raced.db).remove("alice", { revision: null })).toEqual({
      ok: false,
      error: "clash",
      held: { value: address, revision: REVISION },
    });
    expect(raced.queries.map(({ text }) => text)).toEqual([
      SELECT_DRAFT,
      DELETE_DRAFT_AT,
      SELECT_DRAFT,
    ]);
  });

  it("answers unavailable when the database can't be reached, logging no address", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db } = fakeDb(undefined, () => new Error("fetch failed"));
    const store = sqlRouteDraftStore(db);
    const unavailable = { ok: false, error: "unavailable" };
    expect(await store.get("alice")).toEqual(unavailable);
    expect(await store.save("alice", address, "replace")).toEqual(unavailable);
    expect(await store.save("alice", address, { revision: SEEN })).toEqual(unavailable);
    expect(await store.remove("alice", "replace")).toEqual(unavailable);
    expect(await store.remove("alice", { revision: SEEN })).toEqual(unavailable);
    expect(warn).toHaveBeenCalledWith("route_draft_store_unreachable", {
      action: "save",
      error: "fetch failed",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("Oslo");
  });

  it("answers unavailable, logged as an error, when Postgres refuses a statement", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { db } = fakeDb(undefined, () => dbError("relation does not exist", "42P01"));
    expect(await sqlRouteDraftStore(db).save("alice", address, { revision: null })).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(error).toHaveBeenCalledWith("route_draft_store_failed", {
      action: "save",
      code: "42P01",
      error: "relation does not exist",
    });
    expect(JSON.stringify(error.mock.calls)).not.toContain("Oslo");
  });

  it("answers unavailable, logged as an error, when a row comes back without its revision", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = sqlRouteDraftStore(fakeDb(() => [{ value: address, revision: null }]).db);
    expect(await store.get("alice")).toEqual({ ok: false, error: "unavailable" });
    expect(error).toHaveBeenCalledWith("route_draft_store_failed", {
      action: "get",
      code: "missing_columns",
      error: "route_draft_row_columns",
    });
  });

  it("reads and writes a comparison in its own table, refusing a route draft", async () => {
    const value = new URLSearchParams([
      ["with", address],
      ["at", "0"],
    ]).toString();
    const { db, queries } = fakeDb(() => [row(value)]);
    const store = sqlRevisionStore(db, ROUTE_COMPARISON);
    expect(await store.get("alice")).toEqual({ ok: true, held: { value, revision: REVISION } });
    expect(queries[0]?.text).toContain("from route_comparisons");
    expect(await store.save("alice", address, "replace")).toEqual({ ok: false, error: "invalid" });
  });
});
