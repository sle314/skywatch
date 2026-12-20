// `pnpm db:migrate`: applies the migrations not yet applied, as the login at
// MIGRATE_DATABASE_URL (`pnpm db:logins` makes it), refusing any other login.

import { connectionSecrets } from "../src/accounts/logins.helpers.ts";
import { migrateAsMigrator } from "../src/accounts/logins.ts";
import { withDatabase } from "./client-db.ts";
import { migrationFiles } from "./migration-files.ts";

const connectionString = process.env.MIGRATE_DATABASE_URL;
if (!connectionString) {
  console.error("migrate_database_url_missing");
  process.exit(1);
}

await withDatabase(
  connectionString,
  "migration_failed",
  async (db) => {
    const applied = await migrateAsMigrator(db, await migrationFiles());
    console.info("migrations_applied", { versions: applied });
  },
  connectionSecrets(connectionString),
);
