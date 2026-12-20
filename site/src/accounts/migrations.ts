// Plain Node runs this file through `db/migrate.ts`, stripping only its types: no `@/` imports,
// no `server-only` (it throws outside Next) and no syntax that needs compiling (enums,
// namespaces, parameter properties).

/** A migration: its file name without `.sql`, and the statements in it. */
export interface Migration {
  version: string;
  sql: string;
}

/** A statement inside a migration's transaction; one without params may hold several. */
export interface MigrationTx {
  query(text: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
}

/** What migrating needs from a connection: `transaction` runs `work` in one transaction,
 * committing what it resolves to and rolling back if it throws. */
export interface MigrationDb {
  transaction<T>(work: (tx: MigrationTx) => Promise<T>): Promise<T>;
}

/** A run stuck behind another, or a file's DDL behind long queries, fails rather than waits. */
export const LOCK_TIMEOUT = "set local lock_timeout = '30s'";

/** Let go when its transaction ends, so it holds through a transaction-mode pooler (Neon's
 * `-pooler` URL), which may send the run's next statement down another server session. */
export const LOCK_MIGRATIONS = "select pg_advisory_xact_lock(hashtext('schema_migrations'))";

/** No migration file creates this, so the first run has somewhere to record itself. Named with
 * its schema for the logins' setup, which searches only `pg_catalog`. */
export const CREATE_MIGRATIONS_TABLE = `create table if not exists public.schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
)`;

export const IS_APPLIED = "select 1 from schema_migrations where version = $1::text";
export const RECORD_APPLIED = "insert into schema_migrations (version) values ($1::text)";

const byVersion = (a: Migration, b: Migration) =>
  a.version < b.version ? -1 : a.version > b.version ? 1 : 0;

/**
 * Applies the migrations not yet recorded, in version order, each with its record in one
 * transaction, and returns the versions applied. Stops at the first that fails, which leaves
 * it and the later ones unapplied. Runs at once take turns file by file, each checking under
 * the lock whether another applied it meanwhile.
 */
export async function migrate(db: MigrationDb, migrations: Migration[]): Promise<string[]> {
  const done: string[] = [];
  for (const { version, sql } of [...migrations].sort(byVersion)) {
    const applied = await db.transaction(async (tx) => {
      await tx.query(LOCK_TIMEOUT);
      await tx.query(LOCK_MIGRATIONS);
      await tx.query(CREATE_MIGRATIONS_TABLE);
      if ((await tx.query(IS_APPLIED, [version])).length > 0) return false;
      await tx.query(sql);
      await tx.query(RECORD_APPLIED, [version]);
      return true;
    });
    if (applied) done.push(version);
  }
  return done;
}
