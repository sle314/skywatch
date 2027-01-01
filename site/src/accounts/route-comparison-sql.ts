// The comparison store's statements, every one scoped by `owner = $1` and every parameter cast,
// as the driver sends them all as text.

/** The owner's comparison, if any. */
export const SELECT_COMPARISON = `select comparison, revision::text as revision
from route_comparisons
where owner = $1::text`;

/** Stores the owner's comparison under a new revision, replacing any. $1 owner, $2 the value. */
export const UPSERT_COMPARISON = `insert into route_comparisons (owner, comparison, revision, updated_at)
values ($1::text, $2::text, gen_random_uuid(), now())
on conflict (owner) do update
set comparison = excluded.comparison, revision = excluded.revision, updated_at = excluded.updated_at
returning comparison, revision::text as revision`;

/** Stores the owner's first comparison, returning no row when one is stored already. */
export const INSERT_COMPARISON = `insert into route_comparisons (owner, comparison, revision, updated_at)
values ($1::text, $2::text, gen_random_uuid(), now())
on conflict (owner) do nothing
returning comparison, revision::text as revision`;

/** Replaces the owner's comparison under a new revision, returning no row unless the stored one
 * is still at revision $3. */
export const UPDATE_COMPARISON = `update route_comparisons
set comparison = $2::text, revision = gen_random_uuid(), updated_at = now()
where owner = $1::text and revision = $3::uuid
returning comparison, revision::text as revision`;

/** Deletes the owner's comparison. */
export const DELETE_COMPARISON = `delete from route_comparisons where owner = $1::text`;

/** Deletes the owner's comparison, returning no row unless it was still at revision $2. */
export const DELETE_COMPARISON_AT = `delete from route_comparisons
where owner = $1::text and revision = $2::uuid
returning revision::text as revision`;
