import type { RevisionKind } from "@/accounts/revision-store";

/** A kind's statements, every one scoped by `owner = $1` and every parameter cast, as the driver
 * sends them all as text; $2 is the value. The table and column are the kind's constants, never
 * input. */
export function revisionStatements({ table, column }: Pick<RevisionKind, "table" | "column">) {
  const returning = `returning ${column} as value, revision::text as revision`;
  return {
    select: `select ${column} as value, revision::text as revision
from ${table}
where owner = $1::text`,
    /** Stores the value under a new revision, replacing any. */
    upsert: `insert into ${table} (owner, ${column}, revision, updated_at)
values ($1::text, $2::text, gen_random_uuid(), now())
on conflict (owner) do update
set ${column} = excluded.${column}, revision = excluded.revision, updated_at = excluded.updated_at
${returning}`,
    /** Stores the first value, returning no row when one is stored already. */
    insert: `insert into ${table} (owner, ${column}, revision, updated_at)
values ($1::text, $2::text, gen_random_uuid(), now())
on conflict (owner) do nothing
${returning}`,
    /** Replaces the value under a new revision, returning no row unless it is still at $3. */
    update: `update ${table}
set ${column} = $2::text, revision = gen_random_uuid(), updated_at = now()
where owner = $1::text and revision = $3::uuid
${returning}`,
    delete: `delete from ${table} where owner = $1::text`,
    /** Deletes the value, returning no row unless it was still at revision $2. */
    deleteAt: `delete from ${table}
where owner = $1::text and revision = $2::uuid
returning revision::text as revision`,
  };
}
