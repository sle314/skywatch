# Skywatch

Weather for many cities side by side: the coming days at five times a day, from
[Open-Meteo](https://open-meteo.com/) (free, no API key). Cities stay in the browser, and so do
saved city lists unless you sign in with Google, which keeps them in your account. The route
forecast (`/route`) shows the weather at each town along a drive, at the hour you get there; it
plans routes with [GraphHopper](https://www.graphhopper.com/) and names the towns on the way
from a bundled list of [GeoNames](https://www.geonames.org/) places (CC BY 4.0).
`docs/product.md` says what it is for; `AGENTS.md` holds the rules for working on it.

Built with Next.js 16, React 19, Tailwind 4, shadcn/ui on Base UI, next-intl, Biome, Vitest and
Playwright, checked in CI and deployed to Vercel from GitHub Actions.

## Requirements

- Node 26: with [mise](https://mise.jdx.dev), the committed `mise.toml` selects it in this
  folder without any user config (`mise trust && mise install` once per checkout). CI and
  Vercel read `.node-version`; change both together.
- pnpm 12, pinned in `site/package.json`. Node 26 no longer bundles corepack, so
  `npm install -g corepack && corepack enable` provides it.
- Docker, for Semgrep and `scripts/db-check.sh`.
- uv, for prek, the git hook runner.

## Run it

```sh
cd site
pnpm install
pnpm dev            # http://localhost:3000
```

| Command | Does |
|---|---|
| `pnpm check` | Biome, TypeScript, Vitest |
| `pnpm build && pnpm e2e` | Playwright against a production build (Open-Meteo faked from `e2e/fixtures`) |
| `pnpm format` | Biome fixes |
| `scripts/check.sh` | everything CI runs but `db-check.sh` (`--quick` skips build and e2e) |
| `scripts/db-check.sh` | the account list store against a real Postgres in Docker (see below) |
| `pnpm db:migrate` | applies new migrations to the database at `DATABASE_URL` |

After cloning, `uvx prek install` sets up the commit and push hooks.

### Route forecast services

Routes need a routing provider's key in `site/.env.local` (see `site/.env.example`); without
one, the route view says routing isn't set up and the rest of the site works as before.

| Variable | Does |
|---|---|
| `ROUTING_PROVIDER` | which adapter plans routes; `graphhopper` (default) |
| `GRAPHHOPPER_API_KEY` | GraphHopper key, server only. The free non-commercial plan gives 500 credits a day; a search costs about 2. `/api/routes` allows each IP 20 searches an hour, counted per server instance (GraphHopper's own daily limit answers "limit reached" beyond it), the IP read from headers Vercel sets (another host without such a proxy lets clients fake them) |
| `PLACE_FINDER` | which adapter finds towns: `geonames` (default, the bundled list, no service) or `overpass` (OpenStreetMap's public Overpass API, free, no key, often busy; routes up to about 1,250 km at 25 km spacing, where GeoNames has no such limit) |
| `OVERPASS_URL` | other Overpass instances to use instead of the public ones, comma-separated |

`/api/towns` allows each IP 120 lookups an hour, counted like the route searches. The stop list
credits whichever source named the towns (GeoNames, or OpenStreetMap contributors for Overpass).

Providers sit behind two interfaces in `site/src/routing/provider.ts` (`RoutingProvider`,
`PlaceFinder`) that answer the app's own route and town types. Another service (OpenRouteService,
TomTom, OSRM…) is one adapter file in `site/src/routing/providers/`, registered in `provider.ts`
with a recorded answer in `provider.test.ts`; nothing else changes.

### Town list

`site/src/routing/data/towns.tsv` holds GeoNames' places of 5,000 people or more (about 65,000,
2.7 MB; without those GeoNames marks as city districts or as historical, abandoned or destroyed),
read by the `geonames` place finder. GeoNames publishes it under CC BY 4.0, so the route view
credits it under the stop list. To refresh it:

```sh
dl="$(mktemp -d)"   # keeps the 15 MB download out of the repo
curl -L -o "$dl/cities5000.zip" https://download.geonames.org/export/dump/cities5000.zip
unzip "$dl/cities5000.zip" -d "$dl"
python3 -I scripts/towns-data.py "$dl/cities5000.txt"   # rewrites site/src/routing/data/towns.tsv
```

### Accounts database

A signed-in visitor's saved lists are kept in a
[Neon](https://neon.com/) Postgres database, reached from the server only through
`@neondatabase/serverless` over HTTP. Without `DATABASE_URL` (or any of the sign-in variables) accounts
are off and lists stay in the browser.

| Variable | Does |
|---|---|
| `DATABASE_URL` | Neon's pooled connection string, server only, never logged |

Once per database:

1. In Neon, create a free project in AWS eu-central-1 (Frankfurt, beside Vercel's `fra1`) and
   copy the pooled connection string as `DATABASE_URL` into `site/.env.local`, into the
   Vercel project's environment variables for Production (it takes effect on the next deploy),
   and as the secret `DATABASE_URL` of the GitHub environment `production` (see Deploy), which
   lets each deploy apply the migrations.
2. `scripts/db-check.sh` (needs Docker): applies `site/db/migrations` to a throwaway
   `postgres:17-alpine` container and runs the list store's contract
   (`site/src/accounts/list-store.contract.ts`) through the store's own code and SQL, via
   `psql` inside the container. Not part of `scripts/check.sh`; CI runs it on every run.
3. Optional: `cd site && pnpm db:migrate` applies the migrations not yet applied (recorded in
   `schema_migrations`) to the database at `DATABASE_URL`, read from the environment or
   `.env.local`. Each deploy runs it before building, when GitHub has the secret; by hand it is
   for a database without one, or to migrate ahead of a deploy. Two runs at once take turns (an
   advisory lock).

A migration is a new `site/db/migrations/NNNN_name.sql`, applied in name order, each in its own
transaction; never edit one already applied. A deploy applies it before its build goes live, and
keeps it if the build fails, so it must also work with the code already live (add before you
drop).

### Google sign-in

The header offers "Sign in with Google" ([Auth.js](https://authjs.dev/), `next-auth` v5) once
all four account variables are set; with any one missing there is no sign-in and `/api/auth`
answers 404. Sessions live in an encrypted cookie only (no database tables), for 30 days from
the last visit: each page load while signed in renews it. Google is asked for `openid profile` only: the account is known by Google's own id
for the person, and no email address is received.

| Variable | Does |
|---|---|
| `AUTH_SECRET` | encrypts the session cookie; `npx auth secret` or `openssl rand -base64 33` |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | the Google OAuth client |
| `AUTH_TRUST_HOST` | `true` for a local `pnpm start` with the keys set; `pnpm dev` and Vercel need none |

Once:

1. In the Google Cloud console, set up the OAuth consent screen: external, the app's name and a
   support email, scopes `openid` and `profile` only. Under Branding, the home page is the site's
   address, the privacy policy `/privacy` on it (the header links to it, as Google asks), and the
   authorized domain the site's host. Set its publishing status to "In
   production" (while "Testing", only listed test users can sign in; these scopes need no
   verification by Google).
2. Create an OAuth client of type Web application with the redirect URIs
   `http://localhost:3000/api/auth/callback/google` and
   `https://<vercel domain>/api/auth/callback/google`. Google takes no wildcards, so a Preview
   deployment can sign in only on a fixed preview domain added there too.
3. Put `AUTH_SECRET`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` (with `DATABASE_URL`, above) in
   `site/.env.local` and in the Vercel project's environment variables for Production, then
   redeploy.

The e2e tests always run with the four variables empty (`playwright.config.ts`), so they check
the site without sign-in even where `.env.local` holds the keys.

## Deploy

A push to `main` runs the checks, then `.github/workflows/deploy.yml` applies new database
migrations (with accounts set up), builds on Vercel and puts the build live, as long as `main`
hasn't moved on meanwhile. Vercel's own Git builds are
off (`site/vercel.json`), so nothing unchecked deploys. Once:

1. `cd site && npx vercel link` (creates the Vercel project; set its root directory to `site`).
2. In GitHub, add an environment `production` with the secrets `VERCEL_TOKEN`,
   `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (the last two are in `site/.vercel/project.json`).
   With accounts, add `DATABASE_URL` there too (Accounts database, step 1); without it the
   deploy skips the migrations with a notice.
3. In the Vercel project's settings, add `GRAPHHOPPER_API_KEY` as an environment variable for
   Production (and Preview if wanted). It is read at request time, so it needs no rebuild of
   the code, only a redeploy to take effect.
