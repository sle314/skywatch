import "server-only";
import { type Db, logStoreFailure, type Row } from "@/accounts/db";
import type { RevisionBasis, Revisioned } from "@/accounts/revision";
import { revisionStatements } from "@/accounts/revision-sql";
import type { RevisionKind, RevisionResult, RevisionStore } from "@/accounts/revision-store";

const UNAVAILABLE: RevisionResult = { ok: false, error: "unavailable" };

/** A row back without the columns every statement returns: a bug, as for a refused one. */
class MissingColumns extends Error {
  readonly code = "missing_columns";
}

const clash = (held: Revisioned | null): RevisionResult => ({ ok: false, error: "clash", held });

/** A `RevisionStore` for `kind` over any `Db` running Postgres' SQL. */
export function sqlRevisionStore(db: Db, kind: RevisionKind): RevisionStore {
  const sql = revisionStatements(kind);

  /** The stored row's revision and its value, null when the value doesn't read as its kind
   * (warned), which the next save replaces; null for no row. */
  function heldOf(rows: Row[]): { revision: string; held: Revisioned | null } | null {
    const [row] = rows;
    if (!row) return null;
    if (typeof row.revision !== "string") throw new MissingColumns(`${kind.event}_row_columns`);
    const value = kind.check(row.value);
    if (value !== null) return { revision: row.revision, held: { value, revision: row.revision } };
    console.warn(`${kind.event}_row_unreadable`, {});
    return { revision: row.revision, held: null };
  }
  const storedOf = (rows: Row[]) => heldOf(rows)?.held ?? null;

  /** A failed call as the store's answer, logged without the value. */
  function failure(action: string, error: unknown): RevisionResult {
    const events = {
      failed: `${kind.event}_store_failed`,
      unreachable: `${kind.event}_store_unreachable`,
    };
    logStoreFailure(events, action, error);
    return UNAVAILABLE;
  }

  async function guarded(action: string, call: () => Promise<RevisionResult>) {
    try {
      return await call();
    } catch (error) {
      return failure(action, error);
    }
  }
  const run = (action: string, text: string, params: unknown[]) =>
    guarded(action, async () => ({ ok: true, held: storedOf(await db.query(text, params)) }));

  /** Writes `value` over the one at `revision`, or as the first when null; on a miss the
   * account's is read again in a statement of its own, answered as the clash. */
  async function writeOver(owner: string, value: string, revision: string | null) {
    const written =
      revision === null
        ? await db.query(sql.insert, [owner, value])
        : await db.query(sql.update, [owner, value, revision]);
    if (written.length > 0) return { ok: true, held: storedOf(written) } as const;
    const stored = heldOf(await db.query(sql.select, [owner]));
    // A stored value that no longer reads counts as none, so a write based on none replaces it.
    if (revision === null && stored && stored.held === null) {
      const over = await db.query(sql.update, [owner, value, stored.revision]);
      if (over.length > 0) return { ok: true, held: storedOf(over) } as const;
      return clash(storedOf(await db.query(sql.select, [owner])));
    }
    return clash(stored?.held ?? null);
  }

  async function removeAt(owner: string, revision: string | null): Promise<RevisionResult> {
    if (revision !== null && (await db.query(sql.deleteAt, [owner, revision])).length > 0) {
      return { ok: true, held: null };
    }
    const stored = heldOf(await db.query(sql.select, [owner]));
    if (stored?.held) return clash(stored.held);
    // A stored value that no longer reads counts as none, so it goes too, by its revision.
    if (stored && (await db.query(sql.deleteAt, [owner, stored.revision])).length === 0) {
      const now = storedOf(await db.query(sql.select, [owner]));
      if (now) return clash(now);
    }
    return { ok: true, held: null };
  }

  return {
    get: (owner) => run("get", sql.select, [owner]),
    async save(owner, input, basis: RevisionBasis) {
      const value = kind.check(input);
      if (value === null) return { ok: false, error: "invalid" };
      if (basis === "replace") return run("save", sql.upsert, [owner, value]);
      return guarded("save", () => writeOver(owner, value, basis.revision));
    },
    remove(owner, basis: RevisionBasis) {
      if (basis === "replace") return run("remove", sql.delete, [owner]);
      return guarded("remove", () => removeAt(owner, basis.revision));
    },
  };
}
