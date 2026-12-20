-- Each account's saved city lists. `name_key` is `nameKey(name)` made in the app, never
-- `lower(name)`, so the database and the browser agree on which names clash.
create table city_lists (
  owner text not null,
  id text not null,
  name text not null,
  name_key text not null,
  cities jsonb not null,
  start date,
  position integer not null,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

create unique index city_lists_owner_name_key on city_lists (owner, name_key);
