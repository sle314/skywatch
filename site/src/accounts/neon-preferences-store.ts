import "server-only";
import { type Db, logStoreFailure, type Row } from "@/accounts/db";
import { readPreferences } from "@/accounts/preferences";
import { MERGE_PREFERENCES, SELECT_PREFERENCES } from "@/accounts/preferences-sql";
import type { PreferencesResult, PreferencesStore } from "@/accounts/preferences-store";

const preferencesOf = (rows: Row[]): PreferencesResult => ({
  ok: true,
  preferences: readPreferences(rows[0]?.preferences),
});

/** A `PreferencesStore` over any `Db` running Postgres' SQL. */
export function sqlPreferencesStore(db: Db): PreferencesStore {
  async function run(action: string, text: string, params: unknown[]): Promise<PreferencesResult> {
    try {
      return preferencesOf(await db.query(text, params));
    } catch (error) {
      logStoreFailure(
        { failed: "preferences_store_failed", unreachable: "preferences_store_unreachable" },
        action,
        error,
      );
      return { ok: false, error: "unavailable" };
    }
  }

  return {
    get: (owner) => run("get", SELECT_PREFERENCES, [owner]),
    save: (owner, preferences) =>
      run("save", MERGE_PREFERENCES, [owner, JSON.stringify(preferences)]),
  };
}
