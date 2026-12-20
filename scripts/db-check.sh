#!/usr/bin/env bash
# Checks the account database against a real Postgres, in a throwaway container: sets up the
# two logins as an owner made as Neon makes one (not a superuser), applies site/db/migrations as
# the migrator, then runs the store's shared contract as the site's login through its own code
# and SQL, and checks what each login must not do (site/db/check). Not part of check.sh, as it pulls an image and takes a minute; CI runs it on
# every run (site.yml's db-check).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
image="postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325"
name="skywatch-db-check-$$"

cleanup() { docker rm --force "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

# No network: psql runs inside the container, so nothing outside it, not even another
# container, can reach a server that lets anyone in.
docker run --detach --rm --name "$name" --network none --env POSTGRES_HOST_AUTH_METHOD=trust \
  "$image" >/dev/null

# Over TCP: while the image sets up its database, the server it starts listens on the socket only.
for _ in $(seq 60); do
  docker exec "$name" pg_isready --quiet --host 127.0.0.1 --username postgres && break
  sleep 1
done
docker exec "$name" pg_isready --quiet --host 127.0.0.1 --username postgres || {
  echo "Postgres did not start" >&2
  exit 1
}

# The superuser only makes what Neon hands over: `neondb_owner`, which may make roles and
# databases, in Neon's `neon_superuser` group (not a real superuser), and its database. The
# check runs as that owner, so the rules a superuser skips (Postgres 16+: handing a table to a
# role, setting its default privileges or its password) bite here as on Neon.
docker exec -i "$name" psql --host 127.0.0.1 --username postgres -X -q -v ON_ERROR_STOP=1 <<'SQL'
create role neon_superuser nologin createdb createrole replication bypassrls
  in role pg_read_all_data, pg_write_all_data;
create role neondb_owner login createdb createrole in role neon_superuser;
create database neondb owner neondb_owner;
SQL

cd "$root/site"
DB_CHECK_CONTAINER="$name" pnpm exec vitest run --config db/check/vitest.config.ts
