#!/usr/bin/env bash
# Checks the account list store against a real Postgres: applies site/db/migrations to a
# throwaway container, then runs the store's shared contract through its own code and SQL
# (site/db/check). Not part of check.sh, as it pulls an image and takes a minute; CI runs it on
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

cd "$root/site"
DB_CHECK_CONTAINER="$name" pnpm exec vitest run --config db/check/vitest.config.ts
