-- Each account's trip being planned, as the route view's address query (checked in the app).
-- `revision` changes on every write, so a browser can tell the draft it last saw from a newer one.
create table route_drafts (
  owner text primary key,
  address text not null,
  revision uuid not null,
  updated_at timestamptz not null default now()
);
