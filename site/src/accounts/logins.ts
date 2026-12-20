// Plain Node runs this file through `db/logins.ts`, stripping only its types: no `@/` imports,
// no `server-only` and no syntax that needs compiling (see migrations.ts).
import {
  CREATE_MIGRATIONS_TABLE,
  LOCK_MIGRATIONS,
  LOCK_TIMEOUT,
  type Migration,
  type MigrationDb,
  type MigrationTx,
  migrate,
} from "./migrations.ts";

/** Owns the app's tables and runs the migrations. */
export const MIGRATOR = "skywatch_migrator";
/** The site's own login: reads and writes the app's rows, nothing else. */
export const SITE = "skywatch_site";

/** The passwords to set for the two logins. */
export interface LoginPasswords {
  migrator: string;
  site: string;
}

/** A login that exists already with more than a login should have. */
export class PowerfulLoginError extends Error {
  constructor(role: string) {
    super(`role ${role} has admin powers or belongs to another role; drop it and run again`);
    this.name = "PowerfulLoginError";
  }
}

/** The site's login owns something, so it could change or drop it whatever it is granted. */
export class OwningLoginError extends Error {
  constructor(role: string) {
    super(`role ${role} owns database objects; reassign or drop them and run again`);
    this.name = "OwningLoginError";
  }
}

/** The site's login keeps a right this setup takes away, through a grant it can't revoke. */
export class SiteRightsError extends Error {
  constructor(excess: string[]) {
    super(`role ${SITE} still has ${excess.join(", ")}; revoke it as whoever granted it`);
    this.name = "SiteRightsError";
  }
}

/** Migrating as another login than the migrator. */
export class WrongLoginError extends Error {
  constructor(login: string) {
    super(`connected as ${login}, not ${MIGRATOR}: MIGRATE_DATABASE_URL must be the migrator's`);
    this.name = "WrongLoginError";
  }
}

/** The migrator may create functions in `public`: one matching a call better than the built-in
 * (`format(text, text, text)`, say) would run as the owner here, so `public` stays out of the
 * path and this file names it wherever it means it. */
export const OWNER_SEARCH_PATH = "set local search_path = pg_catalog, pg_temp";

/** Whether the role exists, whether it can do more than log in (a role made in Neon's console,
 * say, belongs to `neon_superuser`), and whether it owns anything, in any database. */
export const ROLE_STATE = `select
  rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls
    or exists (select from pg_auth_members m where m.member = r.oid) as powerful,
  exists (
    select from pg_shdepend d
    where d.refclassid = 'pg_authid'::regclass and d.refobjid = r.oid and d.deptype = 'o'
  ) as owns
from pg_roles r where rolname = $1::text`;

// Postgres quotes the name and the password itself (`%I`, `%L`); only these constant
// templates are written here. Neon takes only a plaintext password (it checks its strength), so
// the statement carries it as written: a server logging statements would log it too.
export const CREATE_ROLE =
  "select format('create role %I login password %L', $1::text, $2::text) as statement";
export const ALTER_ROLE =
  "select format('alter role %I login password %L', $1::text, $2::text) as statement";

/** Since Postgres 16 a role may hand a table to, or set default privileges for, only a role it
 * is a member of. The owner joining the migrator gives the migrator nothing. */
export const JOIN_MIGRATOR = "select format('grant %I to current_user', $1::text) as statement";

/** $1 the migrator, $2 the site: takes back what either login holds on the database and what
 * the owner or the migrator gave the site, so that a run leaves the rights this file grants
 * rather than adding to them. `public` loses `create` on the schema (Postgres 14 and older
 * grant it) and `temporary` on the database, which no login here needs; the owner keeps both. */
export const RESET_RIGHTS = `select format(
  'revoke all on database %3$I from %1$I, %2$I; '
  'grant connect on database %3$I to %1$I, %2$I; '
  'revoke temporary on database %3$I from public; '
  'revoke create on schema public from public; '
  'revoke all on schema public from %2$I; '
  'alter default privileges for role %4$I, %1$I revoke all on tables from %2$I; '
  'alter default privileges for role %4$I, %1$I revoke all on sequences from %2$I; '
  'alter default privileges for role %4$I, %1$I revoke all on routines from %2$I; '
  'alter default privileges for role %4$I, %1$I revoke all on types from %2$I; '
  'alter default privileges for role %4$I, %1$I revoke all on schemas from %2$I; '
  'alter default privileges for role %4$I, %1$I in schema public '
    'revoke all on tables from %2$I; '
  'alter default privileges for role %4$I, %1$I in schema public '
    'revoke all on sequences from %2$I; '
  'alter default privileges for role %4$I, %1$I in schema public '
    'revoke all on routines from %2$I; '
  'alter default privileges for role %4$I, %1$I in schema public revoke all on types from %2$I',
  $1::text, $2::text, current_database(), current_user) as statement`;

/** Statements taking back from the site ($2) everything on what the owner or the migrator ($1)
 * has in `public`. Object by object, as `revoke … on all tables` fails outright on a table
 * someone else owns. */
export const SITE_REVOKES = `select format('revoke all on %s %s from %I', kind, name, $2::text)
  as statement
from (
  select case when c.relkind = 'S' then 'sequence' else 'table' end as kind,
         c.oid::regclass::text as name, c.relowner as owner
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
  union all
  select 'routine', p.oid::regprocedure::text, p.proowner
  from pg_proc p where p.pronamespace = 'public'::regnamespace
  union all
  select 'type', t.oid::regtype::text, t.typowner
  from pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype in ('e', 'd')
) objects
where owner in (current_user::regrole, $1::text::regrole)`;

/** $1 the migrator, $2 the site. Default privileges make every table the migrator creates
 * later readable and writable by the site; `usage` on sequences lets its inserts fill serials. */
export const SCHEMA_GRANTS = `select format(
  'grant usage, create on schema public to %1$I; '
  'grant usage on schema public to %2$I; '
  'alter default privileges for role %1$I in schema public '
    'grant select, insert, update, delete on tables to %2$I; '
  'alter default privileges for role %1$I in schema public grant usage on sequences to %2$I',
  $1::text, $2::text) as statement`;

/** The owner keeps the migration record, so the migrator's default privileges never hand it to
 * the site; taken back if anyone else made it. */
export const KEEP_MIGRATIONS_TABLE = "alter table public.schema_migrations owner to current_user";

/** $1 the migrator, $2 the site: the migrator may only read and add records. */
export const MIGRATIONS_TABLE_GRANTS = `select format(
  'revoke all on public.schema_migrations from %1$I, %2$I; '
  'grant select, insert on public.schema_migrations to %1$I',
  $1::text, $2::text) as statement`;

/** Statements handing the migrator ($1) what the owner made in `public` (tables migrated
 * before the logins were split, say), but the migration record and what an extension brought.
 * Indexes, and sequences behind a column, follow their table. */
export const HAND_OVER = `select format('alter %s %s owner to %I', kind, name, $1::text) as statement
from (
  select case c.relkind when 'v' then 'view' when 'm' then 'materialized view'
                        when 'S' then 'sequence' else 'table' end as kind,
         c.oid::regclass::text as name, c.relowner as owner, 'pg_class'::regclass as catalog, c.oid
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S')
    and c.relname <> 'schema_migrations'
    and not (c.relkind = 'S' and exists (
      select from pg_depend d
      where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype in ('a', 'i')))
  union all
  select 'routine', p.oid::regprocedure::text, p.proowner, 'pg_proc'::regclass, p.oid
  from pg_proc p where p.pronamespace = 'public'::regnamespace
  union all
  select 'type', t.oid::regtype::text, t.typowner, 'pg_type'::regclass, t.oid
  from pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype in ('e', 'd')
) objects
where owner = current_user::regrole and not exists (
  select from pg_depend e
  where e.classid = objects.catalog and e.objid = objects.oid and e.deptype = 'e')`;

/** Statements giving the site ($2) its rights on what the migrator ($1) owns already, which
 * default privileges cover only from when they were set. */
export const SITE_GRANTS = `select format(
  case when c.relkind = 'S' then 'grant usage on sequence %s to %I'
       else 'grant select, insert, update, delete on %s to %I' end,
  c.oid::regclass::text, $2::text) as statement
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S')
  and c.relname <> 'schema_migrations' and c.relowner = $1::text::regrole`;

/** What the site ($1) can still do beyond reading and writing rows, as Postgres answers it
 * (grants to `public` included): only a grantor other than the owner and the migrator leaves
 * any. */
export const SITE_EXCESS = `select array_remove(array[
  case when has_schema_privilege($1::text, 'public', 'create')
    then 'create on schema public' end,
  case when has_database_privilege($1::text, current_database(), 'create, temporary')
    then 'create or temporary on the database' end,
  case when exists (
    select from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege($1::text, c.oid, 'truncate, references, trigger'))
    then 'truncate, references or trigger on a table' end,
  case when has_table_privilege($1::text, 'public.schema_migrations', 'select, insert, update, delete')
    then 'access to schema_migrations' end
], null) as excess`;

/** Answers which login the connection is, and whether it is $1. */
export const CONNECTED_LOGIN =
  "select current_user::text as login, current_user::text = $1::text as is_expected";

/** Runs each statement the query answers. */
async function runEach(tx: MigrationTx, query: string, params: unknown[]): Promise<void> {
  for (const { statement } of await tx.query(query, params)) await tx.query(String(statement));
}

async function setLogin(
  tx: MigrationTx,
  role: string,
  password: string,
  { ownsNothing }: { ownsNothing: boolean },
): Promise<void> {
  const [state] = await tx.query(ROLE_STATE, [role]);
  if (state?.powerful) throw new PowerfulLoginError(role);
  if (state?.owns && ownsNothing) throw new OwningLoginError(role);
  await runEach(tx, state ? ALTER_ROLE : CREATE_ROLE, [role, password]);
}

/**
 * Makes the migrator and the site's login, or sets their passwords, and gives each its rights,
 * in one transaction run as the database's owner. Safe to run again: it then changes the
 * passwords, takes back the site's other rights and hands the migrator what the owner made since.
 */
export async function setUpLogins(db: MigrationDb, passwords: LoginPasswords): Promise<void> {
  const roles = [MIGRATOR, SITE];
  await db.transaction(async (tx) => {
    await tx.query(OWNER_SEARCH_PATH);
    await tx.query(LOCK_TIMEOUT);
    // Not while a migration runs.
    await tx.query(LOCK_MIGRATIONS);
    await setLogin(tx, MIGRATOR, passwords.migrator, { ownsNothing: false });
    await setLogin(tx, SITE, passwords.site, { ownsNothing: true });
    await runEach(tx, JOIN_MIGRATOR, [MIGRATOR]);
    await runEach(tx, RESET_RIGHTS, roles);
    await runEach(tx, SITE_REVOKES, roles);
    await runEach(tx, SCHEMA_GRANTS, roles);
    await tx.query(CREATE_MIGRATIONS_TABLE);
    await tx.query(KEEP_MIGRATIONS_TABLE);
    await runEach(tx, MIGRATIONS_TABLE_GRANTS, roles);
    await runEach(tx, HAND_OVER, [MIGRATOR]);
    await runEach(tx, SITE_GRANTS, roles);
    const [check] = await tx.query(SITE_EXCESS, [SITE]);
    const excess = Array.isArray(check?.excess) ? check.excess.map(String) : [];
    if (excess.length > 0) throw new SiteRightsError(excess);
  });
}

/** Applies the migrations as the migrator only: tables another login made would be the site's
 * only through a grant nothing gives. */
export async function migrateAsMigrator(
  db: MigrationDb,
  migrations: Migration[],
): Promise<string[]> {
  const [connected] = await db.transaction((tx) => tx.query(CONNECTED_LOGIN, [MIGRATOR]));
  if (!connected?.is_expected) throw new WrongLoginError(String(connected?.login));
  return migrate(db, migrations);
}
