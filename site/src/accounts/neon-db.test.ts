import { neonConfig } from "@neondatabase/serverless";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DB_TIMEOUT_MS, neonDb, serverStore } from "@/accounts/neon-db";

const TEXT = 25;
const JSONB = 3802;

/** What Neon's HTTP endpoint answers for one statement, every value sent as text. */
const result = (fields: [string, number][], rows: (string | null)[][]) => ({
  fields: fields.map(([name, dataTypeID]) => ({ name, dataTypeID })),
  rows,
});

/** Fakes the driver's `fetch`, answering `body` and recording each call. */
function fakeFetch(body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  neonConfig.fetchFunction = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status: 200 });
  };
  return calls;
}

const CONNECTION = "postgresql://user@ep-example.eu-central-1.aws.neon.tech/lists";

afterEach(() => {
  neonConfig.fetchFunction = undefined;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("serverStore", () => {
  it("is null while accounts are off, then makes its store once", () => {
    const make = vi.fn(() => ({}));
    const store = serverStore(make);
    vi.stubEnv("DATABASE_URL", "");
    expect(store()).toBeNull();
    for (const name of ["AUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"]) {
      vi.stubEnv(name, "set");
    }
    vi.stubEnv("DATABASE_URL", CONNECTION);
    expect(store()).toBe(store());
    expect(make).toHaveBeenCalledOnce();
  });
});

describe("neonDb", () => {
  it("sends a transaction as one batch, with a timeout signal on that one request", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const calls = fakeFetch({
      results: [result([["pg_advisory_xact_lock", 2278]], [[""]]), result([["id", TEXT]], [["a"]])],
    });
    const rows = await neonDb(CONNECTION).transaction([
      { text: "select lock($1::text)", params: ["alice"] },
      { text: "insert … returning id", params: ["alice", "a"] },
    ]);
    expect(rows[1]).toEqual([{ id: "a" }]);
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(JSON.parse(String(call?.init.body))).toEqual({
      queries: [
        { query: "select lock($1::text)", params: ["alice"] },
        { query: "insert … returning id", params: ["alice", "a"] },
      ],
    });
    expect(call?.init.signal).toBeInstanceOf(AbortSignal);
    expect(call?.init.signal?.aborted).toBe(false);
    expect(timeout).toHaveBeenCalledWith(DB_TIMEOUT_MS);
  });

  it("sends a query with a timeout signal and reads jsonb as values", async () => {
    const calls = fakeFetch(
      result(
        [
          ["id", TEXT],
          ["cities", JSONB],
        ],
        [["a", '[{"id":"1"}]']],
      ),
    );
    expect(await neonDb(CONNECTION).query("select id, cities", ["alice"])).toEqual([
      { id: "a", cities: [{ id: "1" }] },
    ]);
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      query: "select id, cities",
      params: ["alice"],
    });
  });

  it("rejects with Postgres' code when a statement fails", async () => {
    neonConfig.fetchFunction = async () =>
      new Response(JSON.stringify({ message: "duplicate key", code: "23505" }), { status: 400 });
    await expect(neonDb(CONNECTION).query("insert", [])).rejects.toMatchObject({ code: "23505" });
  });

  it("never lets an unparsable address, password included, into an error", async () => {
    const calls = fakeFetch({});
    const db = neonDb("postgresql://user:s3cret@[bad/lists");
    await expect(db.query("select 1", [])).rejects.toThrow(/^database_url_invalid$/);
    await expect(db.transaction([{ text: "select 1", params: [] }])).rejects.toThrow(
      /^database_url_invalid$/,
    );
    expect(calls).toEqual([]);
  });
});
