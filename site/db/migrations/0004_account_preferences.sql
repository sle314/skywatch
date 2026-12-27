-- How each account likes the site shown (today which parts of a stop's row show on it), one JSON
-- object per account, checked in the app; a write merges its keys over the stored ones.
create table account_preferences (
  owner text primary key,
  -- An object, so a write's `||` merges keys rather than building an array.
  preferences jsonb not null check (jsonb_typeof(preferences) = 'object'),
  updated_at timestamptz not null default now()
);
