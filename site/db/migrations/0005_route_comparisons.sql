-- Each account's compared trips beside its route draft: the other columns and where the selected
-- one sits, as `with=<trip>&…&at=<n>` (checked in the app). `revision` changes on every write, as
-- the route draft's does. A new table the code before it never reads, so it deploys first.
create table route_comparisons (
  owner text primary key,
  comparison text not null,
  revision uuid not null,
  updated_at timestamptz not null default now()
);
