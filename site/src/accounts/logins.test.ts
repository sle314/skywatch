import { describe, expect, it } from "vitest";
import {
  ALTER_ROLE,
  CONNECTED_LOGIN,
  CREATE_ROLE,
  HAND_OVER,
  JOIN_MIGRATOR,
  KEEP_MIGRATIONS_TABLE,
  MIGRATIONS_TABLE_GRANTS,
  MIGRATOR,
  migrateAsMigrator,
  OWNER_SEARCH_PATH,
  OwningLoginError,
  PowerfulLoginError,
  RESET_RIGHTS,
  ROLE_STATE,
  SCHEMA_GRANTS,
  SITE,
  SITE_EXCESS,
  SITE_GRANTS,
  SITE_REVOKES,
  SiteRightsError,
  setUpLogins,
  WrongLoginError,
} from "@/accounts/logins";
import {
  CREATE_MIGRATIONS_TABLE,
  IS_APPLIED,
  LOCK_MIGRATIONS,
  LOCK_TIMEOUT,
  type MigrationDb,
} from "@/accounts/migrations";

type Row = Record<string, unknown>;

/** A database answering each query from `answers` (by text, then by its first param), and
 * recording every statement with its params in one list per transaction. */
function fakeDb(answers: Map<string, (params: unknown[]) => Row[]> = new Map()) {
  const statements: { text: string; params?: unknown[] }[] = [];
  let transactions = 0;
  const db: MigrationDb = {
    async transaction(work) {
      transactions += 1;
      return work({
        async query(text, params) {
          statements.push(params ? { text, params } : { text });
          return answers.get(text)?.(params ?? []) ?? [];
        },
      });
    },
  };
  return { db, statements, transactions: () => transactions };
}

/** Each statement-building query answering one statement, named after the query. */
const built = (names: Map<string, string>) =>
  new Map([...names].map(([text, name]) => [text, () => [{ statement: name }]]));

const passwords = { migrator: "m".repeat(40), site: "s".repeat(40) };

describe("setUpLogins", () => {
  it("runs every step in one transaction, under the migrations' lock, as Postgres builds it", async () => {
    const names = new Map([
      [CREATE_ROLE, "create role"],
      [JOIN_MIGRATOR, "join"],
      [RESET_RIGHTS, "reset rights"],
      [SITE_REVOKES, "site revokes"],
      [SCHEMA_GRANTS, "schema grants"],
      [MIGRATIONS_TABLE_GRANTS, "record grants"],
      [HAND_OVER, "hand over"],
      [SITE_GRANTS, "site grants"],
    ]);
    const { db, statements, transactions } = fakeDb(built(names));
    await setUpLogins(db, passwords);
    expect(transactions()).toBe(1);
    const roles = [MIGRATOR, SITE];
    expect(statements).toEqual([
      { text: OWNER_SEARCH_PATH },
      { text: LOCK_TIMEOUT },
      { text: LOCK_MIGRATIONS },
      { text: ROLE_STATE, params: [MIGRATOR] },
      { text: CREATE_ROLE, params: [MIGRATOR, passwords.migrator] },
      { text: "create role" },
      { text: ROLE_STATE, params: [SITE] },
      { text: CREATE_ROLE, params: [SITE, passwords.site] },
      { text: "create role" },
      { text: JOIN_MIGRATOR, params: [MIGRATOR] },
      { text: "join" },
      { text: RESET_RIGHTS, params: roles },
      { text: "reset rights" },
      { text: SITE_REVOKES, params: roles },
      { text: "site revokes" },
      { text: SCHEMA_GRANTS, params: roles },
      { text: "schema grants" },
      { text: CREATE_MIGRATIONS_TABLE },
      { text: KEEP_MIGRATIONS_TABLE },
      { text: MIGRATIONS_TABLE_GRANTS, params: roles },
      { text: "record grants" },
      { text: HAND_OVER, params: [MIGRATOR] },
      { text: "hand over" },
      { text: SITE_GRANTS, params: roles },
      { text: "site grants" },
      { text: SITE_EXCESS, params: [SITE] },
    ]);
  });

  it("never writes a password into a statement's text itself", async () => {
    const { db, statements } = fakeDb();
    await setUpLogins(db, passwords);
    const texts = statements.map(({ text }) => text).join("\n");
    expect(texts).not.toContain(passwords.migrator);
    expect(texts).not.toContain(passwords.site);
  });

  it("alters a login that exists, changing its password", async () => {
    const { db, statements } = fakeDb(new Map([[ROLE_STATE, () => [{ powerful: false }]]]));
    await setUpLogins(db, passwords);
    const roleStatements = statements.filter(({ text }) => text === ALTER_ROLE);
    expect(roleStatements.map(({ params }) => params)).toEqual([
      [MIGRATOR, passwords.migrator],
      [SITE, passwords.site],
    ]);
    expect(statements.map(({ text }) => text)).not.toContain(CREATE_ROLE);
  });

  it("refuses a login that exists with powers, failing the whole transaction", async () => {
    const powerful = new Map([
      [ROLE_STATE, (params: unknown[]) => [{ powerful: params[0] === SITE }]],
    ]);
    const { db, statements } = fakeDb(powerful);
    await expect(setUpLogins(db, passwords)).rejects.toThrow(PowerfulLoginError);
    expect(statements.at(-1)).toEqual({ text: ROLE_STATE, params: [SITE] });
  });

  it("refuses a site login that owns something, but lets the migrator own its tables", async () => {
    const owning = (role: string) =>
      new Map([
        [ROLE_STATE, (params: unknown[]) => [{ powerful: false, owns: params[0] === role }]],
      ]);
    await expect(setUpLogins(fakeDb(owning(SITE)).db, passwords)).rejects.toThrow(OwningLoginError);
    await expect(setUpLogins(fakeDb(owning(MIGRATOR)).db, passwords)).resolves.toBeUndefined();
  });

  it("fails the whole transaction when the site keeps rights it may not have", async () => {
    const excess = ["create on schema public"];
    const { db } = fakeDb(new Map([[SITE_EXCESS, () => [{ excess }]]]));
    await expect(setUpLogins(db, passwords)).rejects.toThrow(SiteRightsError);
    await expect(setUpLogins(db, passwords)).rejects.toThrow("create on schema public");
  });
});

describe("migrateAsMigrator", () => {
  const migrations = [{ version: "0001_a", sql: "create table a ()" }];
  const connectedAs = (login: string) =>
    new Map([
      [CONNECTED_LOGIN, (params: unknown[]) => [{ login, is_expected: login === params[0] }]],
    ]);

  it("migrates as the migrator", async () => {
    const { db } = fakeDb(connectedAs(MIGRATOR));
    expect(await migrateAsMigrator(db, migrations)).toEqual(["0001_a"]);
  });

  it("refuses any other login, touching nothing", async () => {
    const { db, statements } = fakeDb(connectedAs("neondb_owner"));
    await expect(migrateAsMigrator(db, migrations)).rejects.toThrow(WrongLoginError);
    await expect(migrateAsMigrator(db, migrations)).rejects.toThrow("connected as neondb_owner");
    expect(statements.map(({ text }) => text)).not.toContain(IS_APPLIED);
  });
});
