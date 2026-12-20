// `pnpm db:logins`: as the owner at DATABASE_ADMIN_URL, makes the migrator's login
// (MIGRATE_DATABASE_URL) and the site's (DATABASE_URL) with the passwords in those addresses,
// or changes their passwords. Prints no address or password.

import { connectionSecrets, loginPasswords } from "../src/accounts/logins.helpers.ts";
import { setUpLogins } from "../src/accounts/logins.ts";
import { withDatabase } from "./client-db.ts";

const urls = {
  admin: process.env.DATABASE_ADMIN_URL,
  migrator: process.env.MIGRATE_DATABASE_URL,
  site: process.env.DATABASE_URL,
};
const { admin } = urls;
const passwords = loginPasswords(urls);
if ("problem" in passwords) {
  console.error("login_urls_refused", passwords);
  process.exit(1);
}
if (!admin) throw new Error("unreachable: loginPasswords checks the admin address");

await withDatabase(
  admin,
  "logins_setup_failed",
  async (db) => {
    await setUpLogins(db, passwords);
    console.info("logins_set_up");
  },
  [
    passwords.migrator,
    passwords.site,
    ...Object.values(urls).flatMap((url) => connectionSecrets(url ?? "")),
  ],
);
