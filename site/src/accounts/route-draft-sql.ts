// The route draft store's statements, every one scoped by `owner = $1` and every parameter cast,
// as the driver sends them all as text.

/** The owner's draft, if any. */
export const SELECT_DRAFT = `select address, revision::text as revision
from route_drafts
where owner = $1::text`;

/** Stores the owner's draft under a new revision, replacing any. $1 owner, $2 the address. */
export const UPSERT_DRAFT = `insert into route_drafts (owner, address, revision, updated_at)
values ($1::text, $2::text, gen_random_uuid(), now())
on conflict (owner) do update
set address = excluded.address, revision = excluded.revision, updated_at = excluded.updated_at
returning address, revision::text as revision`;

/** Stores the owner's first draft, returning no row when one is stored already. $1 owner, $2 the
 * address. */
export const INSERT_DRAFT = `insert into route_drafts (owner, address, revision, updated_at)
values ($1::text, $2::text, gen_random_uuid(), now())
on conflict (owner) do nothing
returning address, revision::text as revision`;

/** Replaces the owner's draft under a new revision, returning no row unless the stored one is
 * still at revision $3. $1 owner, $2 the address. */
export const UPDATE_DRAFT = `update route_drafts
set address = $2::text, revision = gen_random_uuid(), updated_at = now()
where owner = $1::text and revision = $3::uuid
returning address, revision::text as revision`;

/** Deletes the owner's draft. */
export const DELETE_DRAFT = `delete from route_drafts where owner = $1::text`;

/** Deletes the owner's draft, returning no row unless it was still at revision $2. */
export const DELETE_DRAFT_AT = `delete from route_drafts
where owner = $1::text and revision = $2::uuid
returning revision::text as revision`;
