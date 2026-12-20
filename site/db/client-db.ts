import { Pool, type PoolClient } from "@neondatabase/serverless";
import { redacted } from "../src/accounts/logins.helpers.ts";
import type { MigrationDb } from "../src/accounts/migrations.ts";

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
          console.warn("transaction_rollback_failed", {
            error: rollbackError instanceof Error ? rollbackError.message : String(rollbackError),
          });
        });
        throw error;
      }
    },
  };
}

/**
 * Runs `work` on one connection to `connectionString`, logging `failedEvent` with the error's
 * message, minus any of `secrets`, and setting a failing exit code if anything throws.
 */
export async function withDatabase(
  connectionString: string,
  failedEvent: string,
  work: (db: MigrationDb) => Promise<void>,
  secrets: string[] = [],
): Promise<void> {
  const pool = new Pool({ connectionString });
  try {
    // Connecting inside the try: an unparsable URL's error carries the whole URL, password
    // included, as `input`, which an uncaught rejection would print.
    const client = await pool.connect();
    try {
      await work(clientDb(client));
    } finally {
      client.release();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(failedEvent, { error: redacted(message, secrets) });
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
