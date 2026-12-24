-- A saved route's settings (`ListRoute`, checked in the app); null for lists saved from Compare
-- or before routes kept them.
alter table city_lists add column route jsonb;
