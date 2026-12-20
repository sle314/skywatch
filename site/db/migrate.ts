// `pnpm db:migrate`: applies the migrations not yet applied to the database at DATABASE_URL.
import { Pool, type PoolClient } from "@neondatabase/serverless";
import { type MigrationDb, migrate } from "../src/accounts/migrations.ts";
import { migrationFiles } from "./migration-files.ts";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("database_url_missing");
  process.exit(1);
}

/** One client for the whole run: `pool.query` per statement could send `begin` and `commit`
 * down different connections. Over WebSocket, as a file holds several statements. */
function clientDb(client: PoolClient): MigrationDb {
  return {
    async transaction(work) {
      await client.query("begin");
      try {
        const result = await work({
          // Without params a statement goes as a simple query, the only kind that may hold
          // several.
          async query(text, params) {
            return (await (params ? client.query(text, params) : client.query(text))).rows;
          },
        });
        await client.query("commit");
        return result;
      } catch (error) {
        // A rollback that fails too (the connection gone, which ends the transaction anyway)
        // must not hide why the work failed.
        await client.query("rollback").catch((rollbackError: unknown) => {
          console.warn("migration_rollback_failed", {
            error: rollbackError instanceof Error ? rollbackError.message : String(rollbackError),
          });
        });
        throw error;
      }
    },
  };
}

const pool = new Pool({ connectionString });
try {
  // Connecting inside the try: an unparsable URL's error carries the whole URL, password
  // included, as `input`, which an uncaught rejection would print.
  const client = await pool.connect();
  try {
    const applied = await migrate(clientDb(client), await migrationFiles());
    console.info("migrations_applied", { versions: applied });
  } finally {
    client.release();
  }
} catch (error) {
  console.error("migration_failed", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
} finally {
  await pool.end();
}
