// The preferences store's statements, every one scoped by `owner = $1` and every parameter cast,
// as the driver sends them all as text.

/** The owner's preferences, if any. */
export const SELECT_PREFERENCES = `select preferences
from account_preferences
where owner = $1::text`;

/** Merges $2's keys over the owner's stored preferences, so a write of one key keeps the others.
 * $1 owner, $2 the preferences as JSON text. */
export const MERGE_PREFERENCES = `insert into account_preferences (owner, preferences, updated_at)
values ($1::text, $2::jsonb, now())
on conflict (owner) do update
set preferences = account_preferences.preferences || excluded.preferences,
  updated_at = excluded.updated_at
returning preferences`;
