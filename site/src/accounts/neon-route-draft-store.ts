import "server-only";
import type { Db, Row } from "@/accounts/db";
import { neonDb } from "@/accounts/neon-db";
import {
  DELETE_DRAFT,
  DELETE_DRAFT_AT,
  INSERT_DRAFT,
  SELECT_DRAFT,
  UPDATE_DRAFT,
  UPSERT_DRAFT,
} from "@/accounts/route-draft-sql";
import type {
  DraftBasis,
  DraftResult,
  RouteDraft,
  RouteDraftStore,
} from "@/accounts/route-draft-store";
import { errorMessage } from "@/shared/error-message";
import { isRecord } from "@/shared/json";
import { checkedDraft } from "@/trip/trip-draft";

const UNAVAILABLE: DraftResult = { ok: false, error: "unavailable" };

/** A row back without the columns every statement returns: a bug, as for a refused one. */
class MissingColumns extends Error {
  readonly code = "missing_columns";
}

/** The stored row's revision and its draft, null when its address doesn't read as a draft
 * (warned), which the next save replaces; null for no row. */
function heldOf(rows: Row[]): { revision: string; draft: RouteDraft | null } | null {
  const [row] = rows;
  if (!row) return null;
  if (typeof row.revision !== "string") throw new MissingColumns("route_draft_row_columns");
  const checked = checkedDraft(row.address);
  if (checked.ok)
    return { revision: row.revision, draft: { address: checked.address, revision: row.revision } };
  console.warn("route_draft_row_unreadable", {});
  return { revision: row.revision, draft: null };
}

/** The draft a row holds; null when there is none or it doesn't read as one. */
const draftOf = (rows: Row[]): RouteDraft | null => heldOf(rows)?.draft ?? null;

const clash = (draft: RouteDraft | null): DraftResult => ({ ok: false, error: "clash", draft });

/** A failed call as the store's answer, logged without the address. */
function failure(action: string, error: unknown): DraftResult {
  const code = isRecord(error) && typeof error.code === "string" ? error.code : null;
  const reason = errorMessage(error);
  // With a code Postgres refused the statement, a bug; without one it couldn't be reached.
  if (code) console.error("route_draft_store_failed", { action, code, error: reason });
  else console.warn("route_draft_store_unreachable", { action, error: reason });
  return UNAVAILABLE;
}

/** A `RouteDraftStore` over any `Db` running Postgres' SQL; `neonRouteDraftStore` gives it Neon's. */
export function sqlRouteDraftStore(db: Db): RouteDraftStore {
  async function run(action: string, text: string, params: unknown[]): Promise<DraftResult> {
    try {
      return { ok: true, draft: draftOf(await db.query(text, params)) };
    } catch (error) {
      return failure(action, error);
    }
  }

  /** Writes `address` over the draft at `revision`, or as the first when null; on a miss the
   * account's draft is read again in a statement of its own, answered as the clash. */
  async function writeOver(
    owner: string,
    address: string,
    revision: string | null,
  ): Promise<DraftResult> {
    const written =
      revision === null
        ? await db.query(INSERT_DRAFT, [owner, address])
        : await db.query(UPDATE_DRAFT, [owner, address, revision]);
    if (written.length > 0) return { ok: true, draft: draftOf(written) };
    const held = heldOf(await db.query(SELECT_DRAFT, [owner]));
    // A stored address that no longer reads counts as none, so a write based on none replaces it.
    if (revision === null && held && held.draft === null) {
      const over = await db.query(UPDATE_DRAFT, [owner, address, held.revision]);
      if (over.length > 0) return { ok: true, draft: draftOf(over) };
      return clash(draftOf(await db.query(SELECT_DRAFT, [owner])));
    }
    return clash(held?.draft ?? null);
  }

  async function removeAt(owner: string, revision: string | null): Promise<DraftResult> {
    if (revision !== null && (await db.query(DELETE_DRAFT_AT, [owner, revision])).length > 0) {
      return { ok: true, draft: null };
    }
    const held = heldOf(await db.query(SELECT_DRAFT, [owner]));
    if (held?.draft) return clash(held.draft);
    // A stored address that no longer reads counts as none, so it goes too, by its revision.
    if (held && (await db.query(DELETE_DRAFT_AT, [owner, held.revision])).length === 0) {
      const now = draftOf(await db.query(SELECT_DRAFT, [owner]));
      if (now) return clash(now);
    }
    return { ok: true, draft: null };
  }

  async function guarded(action: string, write: () => Promise<DraftResult>) {
    try {
      return await write();
    } catch (error) {
      return failure(action, error);
    }
  }

  return {
    get: (owner) => run("get", SELECT_DRAFT, [owner]),
    async save(owner, input, basis: DraftBasis) {
      const checked = checkedDraft(input);
      if (!checked.ok) return { ok: false, error: "invalid" };
      if (basis === "replace") return run("save", UPSERT_DRAFT, [owner, checked.address]);
      return guarded("save", () => writeOver(owner, checked.address, basis.revision));
    },
    remove(owner, basis: DraftBasis) {
      if (basis === "replace") return run("remove", DELETE_DRAFT, [owner]);
      return guarded("remove", () => removeAt(owner, basis.revision));
    },
  };
}

/** The route drafts' store on Neon, or null when no database is configured. */
export function neonRouteDraftStore(env: { DATABASE_URL?: string }): RouteDraftStore | null {
  return env.DATABASE_URL ? sqlRouteDraftStore(neonDb(env.DATABASE_URL)) : null;
}
