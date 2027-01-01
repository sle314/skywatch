// Run by `scripts/db-check.sh` against a throwaway Postgres: the logins' setup as an owner made as
// Neon makes one (not a superuser), the migrations as the migrator, then the list, route draft,
// comparison and preferences stores' shared contracts as the site's login, through each store's own code and SQL,
// as on Neon, and what each login must not be able to do.
import { beforeAll, describe, expect, it } from "vitest";
import { listStoreContract } from "../../src/accounts/list-store.contract.ts";
import {
  MIGRATOR,
  migrateAsMigrator,
  OwningLoginError,
  SITE,
  setUpLogins,
  WrongLoginError,
} from "../../src/accounts/logins.ts";
import { migrate } from "../../src/accounts/migrations.ts";
import { sqlListStore } from "../../src/accounts/neon-list-store.ts";
import { sqlPreferencesStore } from "../../src/accounts/neon-preferences-store.ts";
import { sqlRouteComparisonStore } from "../../src/accounts/neon-route-comparison-store.ts";
import { sqlRouteDraftStore } from "../../src/accounts/neon-route-draft-store.ts";
import { preferencesStoreContract } from "../../src/accounts/preferences-store.contract.ts";
import { routeComparisonStoreContract } from "../../src/accounts/route-comparison-store.contract.ts";
import { routeDraftStoreContract } from "../../src/accounts/route-draft-store.contract.ts";
import { checked } from "../../src/cities/checked-list.fixture.ts";
import { migrationFiles } from "../migration-files.ts";
import { psqlDb } from "./psql-db.ts";

const container = process.env.DB_CHECK_CONTAINER;
if (!container) throw new Error("db_check_container_missing: run scripts/db-check.sh");
// Made by `scripts/db-check.sh`, named as on Neon.
const OWNER = "neondb_owner";
const DATABASE = "neondb";
const owner = psqlDb(container, OWNER, DATABASE);
const migrator = psqlDb(container, MIGRATOR, DATABASE);
const { db } = psqlDb(container, SITE, DATABASE);
// Only to read stored passwords, which no other login may.
const superuser = psqlDb(container, "postgres", DATABASE);

// The container lets any login in without one, so these only have to differ between runs.
const passwords = (run: number) => ({ migrator: `migrator-${run}`, site: `site-${run}` });
const PERMISSION_DENIED = { code: "42501" };

const storedPassword = async (role: string) =>
  (
    await superuser.db.query("select rolpassword from pg_authid where rolname = $1::text", [role])
  )[0];
const ownerOf = async (table: string, on = owner) =>
  (await on.db.query("select tableowner from pg_tables where tablename = $1::text", [table]))[0];

const emptyTable = async () => {
  await db.query("delete from city_lists", []);
  return sqlListStore(db);
};

const emptyDrafts = async () => {
  await db.query("delete from route_drafts", []);
  return sqlRouteDraftStore(db);
};

const emptyComparisons = async () => {
  await db.query("delete from route_comparisons", []);
  return sqlRouteComparisonStore(db);
};

const emptyPreferences = async () => {
  await db.query("delete from account_preferences", []);
  return sqlPreferencesStore(db);
};

const putPreferences = async (owner: string, value: unknown) => {
  await db.query(
    "insert into account_preferences (owner, preferences) values ($1::text, $2::jsonb) on conflict (owner) do update set preferences = excluded.preferences",
    [owner, JSON.stringify(value)],
  );
};

let passwordsBefore: unknown[] = [];

beforeAll(async () => {
  // As Postgres 14 and older have it: the setup must take this away from the site.
  await owner.db.query("grant create on schema public to public", []);
  await owner.db.query(
    "create type mood as enum ('calm'); create function made_before_fn() returns integer language sql as 'select 1'; create table made_before (id integer)",
    [],
  );
  await setUpLogins(owner.migrationDb, passwords(1));
  const files = await migrationFiles();
  expect(await migrateAsMigrator(migrator.migrationDb, files)).toEqual(
    files.map((file) => file.version).sort(),
  );
  expect(await migrateAsMigrator(migrator.migrationDb, files)).toEqual([]);
  passwordsBefore = [await storedPassword(MIGRATOR), await storedPassword(SITE)];
  // Run again once migrated: the site must keep its rights.
  await setUpLogins(owner.migrationDb, passwords(2));
});

describe("list store on Postgres", () => {
  listStoreContract(emptyTable);

  it("places a new list after the others and keeps a replaced one's place", async () => {
    const store = await emptyTable();
    const oslo = { id: "1", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
    const list = (id: string, name: string) => checked({ id, name, cities: [oslo] });
    await store.save("alice", list("a", "First"));
    await store.save("alice", list("b", "Second"));
    await store.save("alice", list("a", "First again"));
    await store.save("bob", list("c", "Bob's"));
    const positions = await db.query(
      "select owner, id, position from city_lists order by owner, position",
      [],
    );
    expect(positions).toEqual([
      { owner: "alice", id: "a", position: 0 },
      { owner: "alice", id: "b", position: 1 },
      { owner: "bob", id: "c", position: 0 },
    ]);
  });

  it("stores `start` as a date and the places as jsonb", async () => {
    const store = await emptyTable();
    await store.save(
      "alice",
      checked({
        id: "a",
        name: "Trip",
        start: "2027-03-28",
        cities: [
          { id: "1", name: 'O\'Hare \\ "x"', country: "", latitude: 1, longitude: 2, day: 3 },
        ],
      }),
    );
    const [row] = await db.query(
      "select pg_typeof(start)::text as start_type, jsonb_typeof(cities) as cities_type from city_lists",
      [],
    );
    expect(row).toEqual({ start_type: "date", cities_type: "array" });
  });

  it("stores route settings as jsonb, and reads a row whose settings don't read as a list without", async () => {
    const store = await emptyTable();
    const oslo = { id: "1", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
    const route = {
      address: "from=Zagreb%2CCroatia%2C45.81%2C15.97&to=Lisbon%2CPortugal%2C38.71%2C-9.13",
      stamp: "abc",
    };
    await store.save("alice", checked({ id: "a", name: "Trip", cities: [oslo], route }));
    const [row] = await db.query("select pg_typeof(route)::text as route_type from city_lists", []);
    expect(row).toEqual({ route_type: "jsonb" });
    await db.query(
      `update city_lists set route = '{"address":"to=nowhere","stamp":"abc"}'::jsonb where owner = 'alice'`,
      [],
    );
    expect(await store.all("alice")).toEqual({
      ok: true,
      lists: [{ id: "a", name: "Trip", cities: [oslo] }],
    });
  });
});

// Inside this file, not one of its own: check files run in parallel, and this one's `beforeAll`
// sets up the logins every test here relies on.
describe("comparison store on Postgres", () => {
  routeComparisonStoreContract(
    emptyComparisons,
    async (_store, owner) => {
      await db.query(
        "insert into route_comparisons (owner, comparison, revision) values ($1::text, 'spacing=75', gen_random_uuid()) on conflict (owner) do update set comparison = excluded.comparison, revision = excluded.revision",
        [owner],
      );
    },
    async (_store, owner) => {
      const rows = await db.query("select 1 from route_comparisons where owner = $1::text", [
        owner,
      ]);
      return rows.length > 0;
    },
  );
});

describe("route draft store on Postgres", () => {
  routeDraftStoreContract(
    emptyDrafts,
    async (_store, owner) => {
      await db.query(
        "insert into route_drafts (owner, address, revision) values ($1::text, 'spacing=75', gen_random_uuid()) on conflict (owner) do update set address = excluded.address, revision = excluded.revision",
        [owner],
      );
    },
    async (_store, owner) => {
      const rows = await db.query("select 1 from route_drafts where owner = $1::text", [owner]);
      return rows.length > 0;
    },
  );

  it("stores the revision as a uuid", async () => {
    const store = await emptyDrafts();
    await store.save("alice", "from=Oslo%2CNorway%2C59.9%2C10.7", "replace");
    const [row] = await db.query(
      "select pg_typeof(revision)::text as revision_type from route_drafts",
      [],
    );
    expect(row).toEqual({ revision_type: "uuid" });
  });

  it("lets one of two saves at once based on the same draft through, the other a clash", async () => {
    const store = await emptyDrafts();
    const first = await store.save("alice", "from=Oslo%2CNorway%2C59.9%2C10.7", { revision: null });
    if (!first.ok || !first.draft) throw new Error("draft_missing");
    const basis = { revision: first.draft.revision };
    const answers = await Promise.all([
      store.save("alice", "from=Rome%2CItaly%2C41.9%2C12.5", basis),
      store.save("alice", "from=Bern%2CSwitzerland%2C46.9%2C7.4", basis),
    ]);
    const saved = answers.filter((answer) => answer.ok);
    expect(saved).toHaveLength(1);
    expect(answers.filter((answer) => !answer.ok)).toEqual([
      { ok: false, error: "clash", draft: expect.anything() },
    ]);
    expect(await store.get("alice")).toEqual(saved[0]);
  });
});

describe("preferences store on Postgres", () => {
  preferencesStoreContract(emptyPreferences, (_store, owner, value) =>
    putPreferences(owner, value),
  );

  it("keeps a stored key a save doesn't name", async () => {
    const store = await emptyPreferences();
    await putPreferences("alice", { later: true });
    await store.save("alice", { rowFields: { row: ["wind"], details: [] } });
    const [row] = await db.query(
      "select preferences ? 'later' as kept from account_preferences where owner = $1::text",
      ["alice"],
    );
    expect(row).toEqual({ kept: true });
  });
});

describe("logins", () => {
  it("are set up by an owner without a superuser's powers, as on Neon", async () => {
    const [role] = await owner.db.query(
      "select current_user::text as login, rolsuper from pg_roles where rolname = current_user",
      [],
    );
    expect(role).toEqual({ login: OWNER, rolsuper: false });
  });

  it("changes both passwords when run again", async () => {
    expect([await storedPassword(MIGRATOR), await storedPassword(SITE)]).not.toEqual(
      expect.arrayContaining(passwordsBefore),
    );
  });

  it("hands the migrator the tables, and keeps the migration record with the owner", async () => {
    expect(await ownerOf("city_lists")).toEqual({ tableowner: MIGRATOR });
    expect(await ownerOf("route_drafts")).toEqual({ tableowner: MIGRATOR });
    expect(await ownerOf("route_comparisons")).toEqual({ tableowner: MIGRATOR });
    expect(await ownerOf("account_preferences")).toEqual({ tableowner: MIGRATOR });
    expect(await ownerOf("made_before")).toEqual({ tableowner: MIGRATOR });
    const [others] = await owner.db.query(
      "select (select typowner::regrole::text from pg_type where typname = 'mood') as type, (select proowner::regrole::text from pg_proc where proname = 'made_before_fn') as routine",
      [],
    );
    expect(others).toEqual({ type: MIGRATOR, routine: MIGRATOR });
    expect(await ownerOf("schema_migrations")).toEqual({ tableowner: OWNER });
    await db.query("insert into made_before (id) values (1)", []);
    expect(await db.query("select id from made_before", [])).toEqual([{ id: 1 }]);
  });

  it("keeps the site away from the migration record and the tables' shape", async () => {
    for (const statement of [
      "select version from schema_migrations",
      "insert into schema_migrations (version) values ('9999_x')",
      "create table site_made (id integer)",
      "create table public.site_made (id integer)",
      "create temporary table site_made (id integer)",
      "create schema site_made",
      "truncate city_lists",
      "alter table city_lists add column extra integer",
      "drop table city_lists",
      "truncate route_drafts",
      "alter table route_drafts add column extra integer",
      "drop table route_drafts",
      "truncate route_comparisons",
      "alter table route_comparisons add column extra integer",
      "drop table route_comparisons",
      "truncate account_preferences",
      "alter table account_preferences add column extra integer",
      "drop table account_preferences",
    ]) {
      await expect(db.query(statement, [])).rejects.toMatchObject(PERMISSION_DENIED);
    }
  });

  it("keeps the migrator's functions out of the owner's setup", async () => {
    await migrator.db.query(
      "create function public.format(text, text, text) returns text language sql as $$select 'select 1/0'$$",
      [],
    );
    try {
      await setUpLogins(owner.migrationDb, passwords(2));
    } finally {
      await migrator.db.query("drop function public.format(text, text, text)", []);
    }
  });

  it("migrates as no login but the migrator", async () => {
    await expect(migrateAsMigrator(owner.migrationDb, await migrationFiles())).rejects.toThrow(
      WrongLoginError,
    );
  });

  it("takes back what the site was given beyond its rights when run again", async () => {
    await owner.db.query(
      [
        "grant all on all tables in schema public to skywatch_site",
        "grant all on schema public to skywatch_site",
        "grant all on database neondb to skywatch_site",
        "alter default privileges for role skywatch_migrator grant all on tables to skywatch_site",
        "alter default privileges for role neondb_owner in schema public grant all on tables to skywatch_site",
      ].join("; "),
      [],
    );
    await setUpLogins(owner.migrationDb, passwords(4));
    await migrator.db.query("create table made_later (id integer)", []);
    try {
      for (const statement of [
        "truncate city_lists",
        "truncate route_drafts",
        "truncate made_later",
        "select version from schema_migrations",
        "create table site_made (id integer)",
        "create schema site_made",
      ]) {
        await expect(db.query(statement, [])).rejects.toMatchObject(PERMISSION_DENIED);
      }
      expect(await db.query("select id from made_later", [])).toEqual([]);
    } finally {
      await migrator.db.query("drop table made_later", []);
    }
  });

  it("refuses to set up a site login that owns something", async () => {
    // The owner made the site's login, so it may join it to give it a schema, as it could on Neon.
    await owner.db.query(
      "grant skywatch_site to current_user; create schema site_owned authorization skywatch_site; revoke skywatch_site from current_user",
      [],
    );
    try {
      await expect(setUpLogins(owner.migrationDb, passwords(5))).rejects.toThrow(OwningLoginError);
    } finally {
      await owner.db.query(
        "grant skywatch_site to current_user; drop schema site_owned; revoke skywatch_site from current_user",
        [],
      );
    }
  });

  it("lets the migrator only read and add migration records, and make no roles", async () => {
    for (const statement of [
      "delete from schema_migrations",
      "update schema_migrations set version = version",
      "create role made_by_migrator",
    ]) {
      await expect(migrator.db.query(statement, [])).rejects.toMatchObject(PERMISSION_DENIED);
    }
  });

  it("splits a database first migrated as the owner", async () => {
    await owner.db.query("create database migrated_as_owner", []);
    const earlier = psqlDb(container, OWNER, "migrated_as_owner");
    const files = await migrationFiles();
    await migrate(earlier.migrationDb, files);
    await setUpLogins(earlier.migrationDb, passwords(3));
    expect(await ownerOf("city_lists", earlier)).toEqual({ tableowner: MIGRATOR });
    expect(await ownerOf("schema_migrations", earlier)).toEqual({ tableowner: OWNER });
    const migratorThere = psqlDb(container, MIGRATOR, "migrated_as_owner");
    expect(await migrateAsMigrator(migratorThere.migrationDb, files)).toEqual([]);
    const siteThere = psqlDb(container, SITE, "migrated_as_owner");
    const oslo = { id: "1", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
    const list = checked({ id: "a", name: "Trip", cities: [oslo] });
    expect(await sqlListStore(siteThere.db).save("alice", list)).toMatchObject({ ok: true });
    await expect(
      siteThere.db.query("select version from schema_migrations", []),
    ).rejects.toMatchObject(PERMISSION_DENIED);
  });
});
