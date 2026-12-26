import "server-only";
import { neon } from "@neondatabase/serverless";
import { accountsEnabled } from "@/accounts/auth.helpers";
import type { Db } from "@/accounts/db";

/** How long one call to the database may take before it is given up as unreachable. */
export const DB_TIMEOUT_MS = 8000;

/** A `Db` over Neon's HTTP driver: each call is one `fetch`, a transaction one batch. */
export function neonDb(connectionString: string): Db {
  const sql = neon(connectionString);
  // Inside a transaction only the transaction's own options count: a per-query signal is ignored.
  const timed = () => ({ fetchOptions: { signal: AbortSignal.timeout(DB_TIMEOUT_MS) } });
  // The driver writes a URL it can't parse, password included, into its error's message.
  const hidingUrl = (error: unknown): never => {
    if (error instanceof Error && error.message.includes(connectionString)) {
      throw new Error("database_url_invalid");
    }
    throw error;
  };
  return {
    query: (text, params) => sql.query(text, params, timed()).catch(hidingUrl),
    transaction: (statements) =>
      sql
        .transaction(
          statements.map(({ text, params }) => sql.query(text, params)),
          timed(),
        )
        .catch(hidingUrl),
  };
}

let shared: Db | null = null;

/** The site's one database connection, or null when accounts are off. */
function serverDb(): Db | null {
  const url = process.env.DATABASE_URL;
  if (!accountsEnabled(process.env) || !url) return null;
  shared ??= neonDb(url);
  return shared;
}

/** A store over the site's database, made on first use; null while accounts are off. */
export function serverStore<Store>(make: (db: Db) => Store): () => Store | null {
  let store: Store | null = null;
  return () => {
    const db = serverDb();
    if (!db) return null;
    store ??= make(db);
    return store;
  };
}
