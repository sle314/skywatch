# Skywatch

The weather along a drive, at the hour you reach each town, and for many cities side by side.
The route forecast (the start page) plans routes with [GraphHopper](https://www.graphhopper.com/)
and names the towns on the way from a bundled list of [GeoNames](https://www.geonames.org/)
places (CC BY 4.0). Compare cities shows the coming days at five times a day, from
[Open-Meteo](https://open-meteo.com/) (free, no API key), which also gives the route its weather
and the road's heights.
Cities stay in the browser, and so do saved city lists unless you sign in with Google, which
keeps them in your account.
`docs/product.md` says what it is for; `AGENTS.md` holds the rules for working on it.

Built with Next.js 16, React 19, Tailwind 4, shadcn/ui on Base UI, next-intl, Leaflet with
OpenStreetMap's tiles (the route's map), Biome, Vitest and Playwright, checked in CI and deployed
to Vercel from GitHub Actions.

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
| `scripts/db-check.sh` | the account stores against a real Postgres in Docker (see below) |
| `pnpm db:logins` | makes the database's two logins, as its owner (see Accounts database) |
| `pnpm db:migrate` | applies new migrations as the migrator at `MIGRATE_DATABASE_URL` |

After cloning, `uvx prek install` sets up the commit and push hooks.

### Route forecast services

Routes need a routing provider's key in `site/.env.local` (see `site/.env.example`); without
one, the route view says routing isn't set up and the rest of the site works as before.

| Variable | Does |
|---|---|
| `ROUTING_PROVIDER` | which adapter plans routes; `graphhopper` (default) |
| `GRAPHHOPPER_API_KEY` | GraphHopper key, server only. The free non-commercial plan gives 500 credits a day. A search between two places costs 2 (it asks for alternatives); one through places to pass goes in legs of up to `GRAPHHOPPER_MAX_POINTS` points, 1 credit a leg of up to 10 points (3 places to pass 1 credit, 10 places 3, 48 places 13 on the free plan). `/api/routes` allows each IP 40 credits an hour (20 searches between two places), a search charged its cost, counted per server instance (GraphHopper's own daily limit answers "limit reached" beyond it), the IP read from headers Vercel sets (another host without such a proxy lets clients fake them) |
| `GRAPHHOPPER_MAX_POINTS` | optional: the points one GraphHopper request may hold on your plan (start, end and places to pass), 2 to 50, default 5 (the free plan's). A search through more goes as several requests stitched into one route. Set too high, GraphHopper refuses: the server logs `routing_plan_limit_lower`, searches again with the plan's number when the answer names it, and keeps it once that search goes through |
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

| Variable | Where | Does |
|---|---|---|
| `DATABASE_URL` | Vercel, `site/.env.local` | the site's own login, `skywatch_site`: reads and writes the saved lists only |
| `MIGRATE_DATABASE_URL` | GitHub secret, `site/.env.hosted` | the migrator, `skywatch_migrator`: owns the tables and applies the migrations |
| `DATABASE_ADMIN_URL` | `site/.env.hosted`, for one run | Neon's owner, `neondb_owner`: only makes the two logins |

None is ever logged. After the setup below nothing runs as Neon's owner, who can also make
roles and databases: the site can't change the tables or read the migration record, and the
migrator can't make roles.

Once per database:

1. **Neon:** create a free project in AWS eu-central-1 (Frankfurt, beside Vercel's `fra1`). In
   its dashboard, Connect shows the owner's connection string: copy it.
2. **Two passwords:** choose one for each login, long, random and URL-safe, such as two runs
   of `openssl rand -hex 20` (Neon refuses a password set in SQL with under 60 bits of
   entropy). Don't create the roles in Neon's console: those can do more than they need, and
   the setup refuses them.
3. **`.env.hosted`:** copy `site/.env.hosted.example` to `site/.env.hosted` (git-ignored). Put
   the owner's string in `DATABASE_ADMIN_URL`; in `MIGRATE_DATABASE_URL` the same string with
   the user `skywatch_migrator` and its password; in `DATABASE_URL` the same string with the
   user `skywatch_site` and its password (Neon's pooled host, with `-pooler` after the endpoint
   id, works for it too).
4. **Logins:** from `site/`, run `pnpm db:logins`. As the owner, in one transaction, it makes
   both logins (or sets their passwords, when they exist), gives the site's login only `select`,
   `insert`, `update` and `delete` on the app's tables, now and in future, lets the migrator make
   tables but not roles, keeps `schema_migrations` with the owner (the migrator may only read it
   and add to it), and hands the migrator any table the owner made earlier (a database
   migrated as the owner before). Run again, it takes back whatever else the site's login was
   given before granting its rights, and refuses a site login that owns anything. It also takes
   from every role by default (`public`) `create` on the `public` schema, which Postgres 14 and
   older grant, and `temporary` on the database, which no login here needs (the owner keeps it). It checks that both addresses name the
   owner's server and database, and prints no address or password. Neon takes passwords only
   in plaintext, so the statements that set them carry them as written: a server logging
   statements would log them too. Run it again, with the admin address back, to change the
   passwords: the new ones take effect at once, so then put the new addresses in Vercel's
   `DATABASE_URL`, GitHub's `MIGRATE_DATABASE_URL` and `site/.env.local` (step 7) and redeploy
   (Actions, deploy, Run workflow); until then the site's accounts fail.
5. **Remove the admin address** from `site/.env.hosted`.
6. **Migrate:** `pnpm db:migrate` applies the migrations not yet applied (recorded in
   `schema_migrations`) as the migrator, reading `MIGRATE_DATABASE_URL` from the environment
   or `.env.hosted`, and refuses to run as any other login (tables the owner made would be out
   of the site's reach). Each deploy runs it before building once GitHub has the secret (next step);
   by hand it is for the first run, or to migrate ahead of a deploy. Two runs at once take turns
   (an advisory lock).
7. **Secrets:** put `DATABASE_URL` (the site's login) in `site/.env.local` and in the Vercel
   project's environment variables for Production (it takes effect on the next deploy), and
   `MIGRATE_DATABASE_URL` (the migrator) as a secret of the GitHub environment `production`
   (see Deploy), which lets each deploy apply the migrations. A `DATABASE_URL` secret left there
   from before the split is no longer read: delete it.
8. **Retire the owner's password:** in Neon's console, Roles, reset `neondb_owner`'s password,
   so no copy of the owner's address works any more: the admin address used in step 4, and any
   older one (a Vercel `DATABASE_URL` from before the split, now replaced in step 7; a GitHub
   `DATABASE_URL` secret, deleted in step 7; `site/.env.local`, updated in step 7). Do it once
   the new `DATABASE_URL` is deployed, as a site still on the owner's address stops working.
   Run `pnpm db:logins` again later with the new owner address from Connect.

`scripts/db-check.sh` (needs Docker) runs the same setup against a throwaway
`postgres:17-alpine` container, as an owner made as Neon makes one (`neondb_owner`, in a
`neon_superuser` group, not a superuser, owning the database `neondb`), applies `site/db/migrations` as the migrator, and runs the list,
route draft, comparison and preferences stores' contracts (`site/src/accounts/*-store.contract.ts`) as the
site's login, through each store's own code and SQL, via `psql` inside the container; it also checks what each login must
not be able to do. Not part of `scripts/check.sh`; CI runs it on every run.

A migration is a new `site/db/migrations/NNNN_name.sql`, applied in name order, each in its own
transaction; never edit one already applied. A deploy applies it before its build goes live, and
keeps it if the build fails, so it must also work with the code already live (add before you
drop).

### Google sign-in

The header offers "Sign in with Google" ([Better Auth](https://www.better-auth.com/), with no
database) once all four account variables are set; with any one missing there is no sign-in and
`/api/auth` answers 404. Sessions live in an encrypted cookie only (no auth tables), for 30 days
from sign-in; nothing extends them. Changing `AUTH_SECRET` signs everyone out: with no session
store, it is the only way to end a session other than that browser's own Sign out. Google is
asked for `openid profile` only: the account is known by Google's own id for the person, and no
email address is received. Moving from Auth.js signed everyone out once; lists and trips are
kept, and signing in again finds them. `AUTH_TRUST_HOST` is no longer read: delete it wherever
it is set.

| Variable | Does |
|---|---|
| `AUTH_SECRET` | signs and encrypts the session cookie; `openssl rand -base64 33` |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | the Google OAuth client |
| `SITE_URL` | optional: the site's address, which Google's callback is built on; on Vercel production the project's production domain is used |
| `BETTER_AUTH_URL` | `http://localhost:3000` for a local `pnpm start` with the keys set; `pnpm dev` and Vercel need none |

Sign-in works on one address only, the one Google's callback is built on: `SITE_URL` if set,
else the production domain, else `BETTER_AUTH_URL`, else `localhost:3000` in dev. A press of Sign in on any other host (a
deployment's own `*.vercel.app` URL) shows the failure notice at once. Without an address in
production, sign-in stays off and the logs say `sign_in_off_site_url_missing`.

Once:

1. In the Google Cloud console, set up the OAuth consent screen: external, the app's name and a
   support email, scopes `openid` and `profile` only. Under Branding, the home page is the site's
   address, the privacy policy `/privacy` on it (the header links to it, as Google asks), and the
   authorized domain the site's host. Set its publishing status to "In
   production" (while "Testing", only listed test users can sign in; these scopes need no
   verification by Google).
2. Create an OAuth client of type Web application with the redirect URIs
   `http://localhost:3000/api/auth/callback/google` and
   `https://<site address>/api/auth/callback/google`, the address sign-in is built on (above:
   `SITE_URL` if set, else the production domain). Auth.js used the same path, so a client set
   up for it needs no change. Google takes no wildcards, and there are no preview deployments:
   sign-in works on that address and `localhost:3000` only.
3. Put `AUTH_SECRET`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` (with `DATABASE_URL`, above) in
   `site/.env.local` and in the Vercel project's environment variables for Production, then
   redeploy.
4. Check it: with `pnpm dev`, sign in on `localhost:3000`, see your name in the header, reload,
   and sign out. Then do the same on the site address.

The e2e tests always run with the four variables empty (`playwright.config.ts`), so they check
the site without sign-in even where `.env.local` holds the keys.

## Icons

`site/src/app/icon.svg` is the site's mark, the icon modern browsers show. After changing it,
`python3 -I scripts/app-icon.py` draws `favicon.ico` (for browsers without SVG icons) and
`apple-icon.png` (home screens, the tile filling the square) from it. It reads flat shapes only:
`rect` (with `rx`), `circle`, `ellipse` and `polygon`, each with its own `#rgb` or `#rrggbb` fill
and an optional `opacity` or `fill-opacity`, in plain numbers; it stops at a group, transform,
stroke or style rather than draw it wrong. The first shape is the tile, which the home-screen
icon stretches to fill its square.

## Deploy

A push to `main` runs the checks, then `.github/workflows/deploy.yml` applies new database
migrations (with accounts set up), builds on Vercel and puts the build live, as long as no
later commit on `main` changes the site meanwhile. A push of only `docs/` and Markdown runs
nothing. Vercel's own Git builds are
off (`site/vercel.json`), so nothing unchecked deploys. Once:

1. `cd site && npx vercel link` (creates the Vercel project; set its root directory to `site`).
2. In GitHub, add an environment `production` with the secrets `VERCEL_TOKEN`,
   `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (the last two are in `site/.vercel/project.json`).
   Set all three or none: with only some, the deploy stops with an error.
   With accounts, add `MIGRATE_DATABASE_URL` there too (the migrator's login, Accounts
   database, step 7); without it the deploy skips the migrations with a notice.
3. In the Vercel project's settings, add `GRAPHHOPPER_API_KEY` as an environment variable for
   Production (and Preview if wanted). It is read at request time, so it needs no rebuild of
   the code, only a redeploy to take effect.

## Licence

The code is under the MIT licence (`LICENSE`). It covers the code only, not the data it
shows: forecasts from Open-Meteo, map tiles and data from OpenStreetMap, and town names from
GeoNames (CC BY 4.0), each under its own terms and credited in the app.
