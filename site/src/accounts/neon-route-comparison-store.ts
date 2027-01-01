import "server-only";
import { type Db, logStoreFailure, type Row } from "@/accounts/db";
import {
  DELETE_COMPARISON,
  DELETE_COMPARISON_AT,
  INSERT_COMPARISON,
  SELECT_COMPARISON,
  UPDATE_COMPARISON,
  UPSERT_COMPARISON,
} from "@/accounts/route-comparison-sql";
import type {
  ComparisonResult,
  RouteComparison,
  RouteComparisonStore,
} from "@/accounts/route-comparison-store";
import type { DraftBasis } from "@/accounts/route-draft-store";
import { checkedComparison } from "@/trip/comparison/comparison-value";

const UNAVAILABLE: ComparisonResult = { ok: false, error: "unavailable" };

/** A row back without the columns every statement returns: a bug, as for a refused one. */
class MissingColumns extends Error {
  readonly code = "missing_columns";
}

/** The stored row's revision and its comparison, null when its value doesn't read as a comparison
 * (warned), which the next save replaces; null for no row. */
function heldOf(rows: Row[]): { revision: string; comparison: RouteComparison | null } | null {
  const [row] = rows;
  if (!row) return null;
  if (typeof row.revision !== "string") throw new MissingColumns("route_comparison_row_columns");
  const checked = checkedComparison(row.comparison);
  if (checked.ok)
    return {
      revision: row.revision,
      comparison: { comparison: checked.value, revision: row.revision },
    };
  console.warn("route_comparison_row_unreadable", {});
  return { revision: row.revision, comparison: null };
}

/** The comparison a row holds; null when there is none or it doesn't read as one. */
const comparisonOf = (rows: Row[]): RouteComparison | null => heldOf(rows)?.comparison ?? null;

const clash = (comparison: RouteComparison | null): ComparisonResult => ({
  ok: false,
  error: "clash",
  comparison,
});

/** A failed call as the store's answer, logged without the value. */
function failure(action: string, error: unknown): ComparisonResult {
  logStoreFailure(
    { failed: "route_comparison_store_failed", unreachable: "route_comparison_store_unreachable" },
    action,
    error,
  );
  return UNAVAILABLE;
}

/** A `RouteComparisonStore` over any `Db` running Postgres' SQL. */
export function sqlRouteComparisonStore(db: Db): RouteComparisonStore {
  async function run(action: string, text: string, params: unknown[]): Promise<ComparisonResult> {
    try {
      return { ok: true, comparison: comparisonOf(await db.query(text, params)) };
    } catch (error) {
      return failure(action, error);
    }
  }

  /** Writes `value` over the comparison at `revision`, or as the first when null; on a miss the
   * account's comparison is read again in a statement of its own, answered as the clash. */
  async function writeOver(
    owner: string,
    value: string,
    revision: string | null,
  ): Promise<ComparisonResult> {
    const written =
      revision === null
        ? await db.query(INSERT_COMPARISON, [owner, value])
        : await db.query(UPDATE_COMPARISON, [owner, value, revision]);
    if (written.length > 0) return { ok: true, comparison: comparisonOf(written) };
    const held = heldOf(await db.query(SELECT_COMPARISON, [owner]));
    // A stored value that no longer reads counts as none, so a write based on none replaces it.
    if (revision === null && held && held.comparison === null) {
      const over = await db.query(UPDATE_COMPARISON, [owner, value, held.revision]);
      if (over.length > 0) return { ok: true, comparison: comparisonOf(over) };
      return clash(comparisonOf(await db.query(SELECT_COMPARISON, [owner])));
    }
    return clash(held?.comparison ?? null);
  }

  async function removeAt(owner: string, revision: string | null): Promise<ComparisonResult> {
    if (revision !== null && (await db.query(DELETE_COMPARISON_AT, [owner, revision])).length > 0) {
      return { ok: true, comparison: null };
    }
    const held = heldOf(await db.query(SELECT_COMPARISON, [owner]));
    if (held?.comparison) return clash(held.comparison);
    // A stored value that no longer reads counts as none, so it goes too, by its revision.
    if (held && (await db.query(DELETE_COMPARISON_AT, [owner, held.revision])).length === 0) {
      const now = comparisonOf(await db.query(SELECT_COMPARISON, [owner]));
      if (now) return clash(now);
    }
    return { ok: true, comparison: null };
  }

  async function guarded(action: string, write: () => Promise<ComparisonResult>) {
    try {
      return await write();
    } catch (error) {
      return failure(action, error);
    }
  }

  return {
    get: (owner) => run("get", SELECT_COMPARISON, [owner]),
    async save(owner, input, basis: DraftBasis) {
      const checked = checkedComparison(input);
      if (!checked.ok) return { ok: false, error: "invalid" };
      if (basis === "replace") return run("save", UPSERT_COMPARISON, [owner, checked.value]);
      return guarded("save", () => writeOver(owner, checked.value, basis.revision));
    },
    remove(owner, basis: DraftBasis) {
      if (basis === "replace") return run("remove", DELETE_COMPARISON, [owner]);
      return guarded("remove", () => removeAt(owner, basis.revision));
    },
  };
}
