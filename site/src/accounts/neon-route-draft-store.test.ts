import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, Row, Statement } from "@/accounts/db";
import { neonRouteDraftStore, sqlRouteDraftStore } from "@/accounts/neon-route-draft-store";
import {
  DELETE_DRAFT,
  DELETE_DRAFT_AT,
  INSERT_DRAFT,
  SELECT_DRAFT,
  UPDATE_DRAFT,
  UPSERT_DRAFT,
} from "@/accounts/route-draft-sql";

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

const row = (stored: string) => ({ address: stored, revision: REVISION });

const dbError = (message: string, code?: string) => Object.assign(new Error(message), { code });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sql route draft store", () => {
  it("reads the owner's draft, its revision as text", async () => {
    const { db, queries } = fakeDb(() => [row(address)]);
    expect(await sqlRouteDraftStore(db).get("alice")).toEqual({
      ok: true,
      draft: { address, revision: REVISION },
    });
    expect(queries).toEqual([{ text: SELECT_DRAFT, params: ["alice"] }]);
    expect(SELECT_DRAFT).toContain("revision::text as revision");
    expect(SELECT_DRAFT).toContain("where owner = $1::text");
  });

  it("answers no draft when there is no row", async () => {
    expect(await sqlRouteDraftStore(fakeDb().db).get("alice")).toEqual({ ok: true, draft: null });
  });

  it("answers a row that doesn't read as a draft as none, warned", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const unreadable = fakeDb(() => [row("spacing=75")]);
    expect(await sqlRouteDraftStore(unreadable.db).get("alice")).toEqual({ ok: true, draft: null });
    expect(warn).toHaveBeenCalledWith("route_draft_row_unreadable", {});
  });

  it("saves a trip just chosen as `tripQuery` writes it over any stored, every parameter cast", async () => {
    const { db, queries } = fakeDb(() => [row(address)]);
    expect(await sqlRouteDraftStore(db).save("alice", `from=${OSLO}&zoom=3`, "replace")).toEqual({
      ok: true,
      draft: { address, revision: REVISION },
    });
    expect(queries).toEqual([{ text: UPSERT_DRAFT, params: ["alice", address] }]);
    expect(UPSERT_DRAFT).toContain("($1::text, $2::text, gen_random_uuid(), now())");
    expect(UPSERT_DRAFT).toContain("on conflict (owner) do update");
  });

  it("saves over the revision a save is based on, or as the first when none", async () => {
    const { db, queries } = fakeDb(() => [row(address)]);
    const store = sqlRouteDraftStore(db);
    const saved = { ok: true, draft: { address, revision: REVISION } };
    expect(await store.save("alice", address, { revision: SEEN })).toEqual(saved);
    expect(await store.save("alice", address, { revision: null })).toEqual(saved);
    expect(queries).toEqual([
      { text: UPDATE_DRAFT, params: ["alice", address, SEEN] },
      { text: INSERT_DRAFT, params: ["alice", address] },
    ]);
    expect(UPDATE_DRAFT).toContain("where owner = $1::text and revision = $3::uuid");
    expect(INSERT_DRAFT).toContain("on conflict (owner) do nothing");
  });

  it("reads the draft again in a statement of its own when a save misses, answering a clash", async () => {
    const { db, queries } = fakeDb(({ text }) => (text === SELECT_DRAFT ? [row(address)] : []));
    expect(await sqlRouteDraftStore(db).save("alice", address, { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      draft: { address, revision: REVISION },
    });
    expect(queries).toEqual([
      { text: UPDATE_DRAFT, params: ["alice", address, SEEN] },
      { text: SELECT_DRAFT, params: ["alice"] },
    ]);
    const gone = fakeDb();
    expect(await sqlRouteDraftStore(gone.db).save("alice", address, { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      draft: null,
    });
  });

  it("saves based on none over a stored draft it can't read, once, by its revision", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db, queries } = fakeDb(({ text }) =>
      text === SELECT_DRAFT ? [row("spacing=75")] : text === UPDATE_DRAFT ? [row(address)] : [],
    );
    expect(await sqlRouteDraftStore(db).save("alice", address, { revision: null })).toEqual({
      ok: true,
      draft: { address, revision: REVISION },
    });
    expect(queries.map(({ text }) => text)).toEqual([INSERT_DRAFT, SELECT_DRAFT, UPDATE_DRAFT]);
    expect(queries[2]?.params).toEqual(["alice", address, REVISION]);

    // Changed again meanwhile: the clash answers what is held now.
    const raced = fakeDb(({ text }) => (text === SELECT_DRAFT ? [row("spacing=75")] : []));
    expect(await sqlRouteDraftStore(raced.db).save("alice", address, { revision: null })).toEqual({
      ok: false,
      error: "clash",
      draft: null,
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
    const deleted = { ok: true, draft: null };
    expect(await store.remove("alice", { revision: SEEN })).toEqual(deleted);
    expect(await store.remove("alice", "replace")).toEqual(deleted);
    expect(queries).toEqual([
      { text: DELETE_DRAFT_AT, params: ["alice", SEEN] },
      { text: DELETE_DRAFT, params: ["alice"] },
    ]);
    expect(DELETE_DRAFT_AT).toContain("where owner = $1::text and revision = $2::uuid");
    expect(DELETE_DRAFT).toContain("where owner = $1::text");
  });

  it("answers a removal that misses with the draft held now, or done when none is", async () => {
    const held = fakeDb(({ text }) => (text === SELECT_DRAFT ? [row(address)] : []));
    expect(await sqlRouteDraftStore(held.db).remove("alice", { revision: SEEN })).toEqual({
      ok: false,
      error: "clash",
      draft: { address, revision: REVISION },
    });
    expect(held.queries.map(({ text }) => text)).toEqual([DELETE_DRAFT_AT, SELECT_DRAFT]);
    const none = fakeDb();
    expect(await sqlRouteDraftStore(none.db).remove("alice", { revision: null })).toEqual({
      ok: true,
      draft: null,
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
      draft: null,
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
      draft: { address, revision: REVISION },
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
    const store = sqlRouteDraftStore(fakeDb(() => [{ address, revision: null }]).db);
    expect(await store.get("alice")).toEqual({ ok: false, error: "unavailable" });
    expect(error).toHaveBeenCalledWith("route_draft_store_failed", {
      action: "get",
      code: "missing_columns",
      error: "route_draft_row_columns",
    });
  });

  it("is null without a database address", () => {
    expect(neonRouteDraftStore({})).toBeNull();
  });
});
