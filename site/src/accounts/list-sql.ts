// The list store's statements. Every one is scoped by `owner = $1`; every parameter is cast, as
// the driver sends them all as text (and `scripts/db-check.sh` writes them in as quoted literals).

/** The owner's lists in saved order. `start` as text: the driver reads a `date` as a local
 * midnight `Date`. */
export const SELECT_LISTS = `select id, name, cities, start::text as start, route
from city_lists
where owner = $1::text
order by position`;

/** Holds saves of one owner's lists one at a time until the transaction ends, so two at once
 * can't both take the last of the lists allowed. */
export const LOCK_OWNER = "select pg_advisory_xact_lock(hashtext($1::text))";

/**
 * Adds a list at the end, or replaces the one with its id in place; returns no row when the
 * owner already holds `$6` lists and the id is new. A name another list holds is tried even then,
 * so the name index refuses it (`duplicate`) before the limit does: a rename the viewer can make.
 * $1 owner, $2 id, $3 name, $4 cities as JSON text, $5 start (`YYYY-MM-DD` or null), $6 the list
 * limit, $7 `nameKey(name)`, $8 the route settings as JSON text or null, $9 whether the save
 * names them (null included, which clears them): a replace that doesn't keeps those stored, so a
 * tab open from before they were kept can't drop them.
 */
export const UPSERT_LIST = `insert into city_lists (owner, id, name, name_key, cities, start, route, position, updated_at)
select $1::text, $2::text, $3::text, $7::text, $4::jsonb, $5::date, $8::jsonb,
  (select coalesce(max(position), -1) + 1 from city_lists where owner = $1::text), now()
where exists (select 1 from city_lists where owner = $1::text and id = $2::text)
   or (select count(*) from city_lists where owner = $1::text) < $6::int
   or exists (select 1 from city_lists where owner = $1::text and name_key = $7::text and id <> $2::text)
on conflict (owner, id) do update
  set name = excluded.name, name_key = excluded.name_key, cities = excluded.cities,
      start = excluded.start, updated_at = excluded.updated_at,
      route = case when $9::boolean then excluded.route else city_lists.route end
returning id`;

export const DELETE_LIST = "delete from city_lists where owner = $1::text and id = $2::text";

/** Postgres' code for a broken unique index: here, another of the owner's lists has the name. */
export const UNIQUE_VIOLATION = "23505";
