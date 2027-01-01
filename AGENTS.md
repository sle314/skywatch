# Working on skywatch

Skywatch shows the weather along a driving route (its start page) and the coming days' weather for
many cities side by side, from Open-Meteo's free forecast. It runs in the browser (cities and
lists in `localStorage`); the only server code is the routing and towns handlers, Google sign-in
(Better Auth at `/api/auth`) and the Server Actions for a signed-in visitor's saved lists, route
draft, compared trips and preferences (see Accounts). What it is for: `docs/product.md`; how to run it:
`README.md`; ideas for later: `docs/ideas.md`.

| Part    | What    | Stack                                                            |
| ------- | ------- | ---------------------------------------------------------------- |
| `site/` | the app | Next.js 16, React 19, Tailwind 4, shadcn/ui (Base UI), next-intl |

The dev site runs on port 3000. The user runs the dev site themselves.

## Commands

`scripts/check.sh` runs everything CI runs but `scripts/db-check.sh` (see Accounts), in order
(`scripts/check.sh site`, `hooks` or `semgrep` for one part, `--quick` to leave out the build and browser
tests). Run it before calling work done.

```sh
# site/
pnpm check                      # Biome, TypeScript, Vitest
pnpm build && pnpm e2e          # Playwright, against a production build
```

Commit hooks (prek: Biome, tsc) only format, lint and type-check; the pre-push hook runs
`scripts/check.sh site --quick` and Semgrep; the build and e2e run only in CI and a full
`scripts/check.sh`. Never skip a hook.
`.claude/settings.json` denies Claude's Read and Edit tools on real `.env` files (`.env`,
`.env.local`, `.env.*.local`, `.env.production`, `.env.development`, `.env.test`,
`.env.hosted`) and denies `git push`; a shell command can still read them, but don't work
around it, ask. After each edit, `.claude/hooks/lint-edited-file.py` formats and lints that file
and hands back what it can't fix: fix it before moving on (its tests: `.claude/hooks/tests/`,
`scripts/check.sh hooks`).

`site/AGENTS.md` is written by `next dev`; leave it as it is. This Next.js is newer than
most training data: read `site/node_modules/next/dist/docs/` before using a Next API.

## Code

- Modern, modular, DRY; small files with one job each.
- Types all the way: no `any`, `@ts-ignore` or `biome-ignore` to silence a checker (a
  `biome-ignore` with a real reason, like the constant theme script, is the exception).
- Logic that can be a pure function is one, in a `.helpers.ts` file with its tests beside it.
- Test what would hurt if it broke (data, sign-in and permissions, what people rely on) and the
  common cases, not every input or helper: one test per behaviour, a flow over many tiny tests,
  no unlikely edge cases or trivial code. A suite that tests everything grows slow and
  unmaintainable; merge or drop tests that only repeat others.
- Comments and logging: read `docs/comment-style.md` before writing or editing code, every
  time. It is short, and it is the only place those rules are written down.
- Every interface text in `site/messages/en.json` (ICU, next-intl), except the `error`
  namespace, which lives in `site/messages/en/error.json` so the root error page can import
  it alone (a unit test checks no client component imports them all); the Biome rule in
  `site/lint/interface-text.grit` rejects literal words in JSX. Biome skips `src/shared/ui`,
  so that rule never checks the primitives: move a new primitive's literal texts (such as a
  screen-reader-only "Close") to messages by hand.
- Light and dark themes; pages work on phones; loading states for anything fetched.
- Text sizes, line heights and letter spacing in rem or em, never px, so text follows the
  browser's font setting (`text-2xs` and `text-3xs` in `globals.css` for the smallest;
  `style-file.grit` checks).
- Outside services go through one small client module per service (timeouts, errors turned
  into typed results), never `fetch` scattered through components. Tests never call real
  services.
- Open-Meteo (forecast, city search, elevation; detail in `docs/open-meteo.md`): called
  from the browser only through `site/src/weather/open-meteo.ts`, at most 3 requests at a time
  across the page. Each place counts against the viewer's free limit, so ask only what is shown:
  for a route only the trip's whole UTC days and one either side, so its towns' first and last
  local dates are whole (each request asks a local day further out, for each stop's zone), and
  the stops reached or left within them, all 16 days only
  when advice on when to leave is asked; the route's Cities tab reads the route's forecast and
  asks nothing; each trip compared in the Trips tab asks its own, only while that tab is open; the route's forecast is cached per place and UTC day,
  kept 30 minutes across reloads (`route-forecast-store.ts`); the road's heights are asked only
  once Altitude is ticked in the graphs or moved onto the rows, and kept in the browser for good,
  per route (`trip/graph/kept-heights.ts`). A forecast is called off once no view waits for it
  (`useLoaded`'s signal). e2e serves `site/e2e/fixtures` (`e2e/open-meteo.ts`) and never reaches
  the network.
- Routing and towns (detail in `docs/routing.md`): through the server only, behind
  `site/src/routing/provider.ts`. To add a service: a server-only adapter in
  `routing/providers/` (its `.helpers.ts`, tests with a fake `fetch`), registered in
  `provider.ts`, and a recorded answer in `provider.test.ts`. Never send `GRAPHHOPPER_API_KEY`
  to the browser or log it, and never ask GraphHopper for elevation (heights come from
  Open-Meteo). Every search costs credits, so fetch routes only on "Find routes" (or "Find routes for
  n trips" in the Trips tab) or a shared link; `/api/routes` and `/api/towns` keep their per-IP hourly limits. Tests fake `fetch`; e2e
  answers `/api/*` with `page.route` (`e2e/routes-api.ts`).
- OpenStreetMap tiles (detail in `docs/map.md`): only from `site/src/map/osm-tiles.ts`'s one
  URL, and the map mounts only while the Map tab is open; Leaflet only through `next/dynamic` with
  `ssr: false` (`trip/leaflet-imports.test.ts` checks). Keep the attribution visible and the
  Referrer-Policy sending the origin; never prefetch tiles, raise `keepBuffer` or cache them
  offline. e2e answers the tile host with `e2e/fixtures/tile.png`.
- Content security policy in `site/next.config.ts` (detail in `docs/security.md`): an outside
  host the browser must reach goes into the matching directive. e2e tests import `test` from
  `site/e2e/csp.ts` (a context a test makes needs `watchCspViolations`, a page or context it
  closes `flushAndClose`). Inline scripts are allowed, so escaping still matters.
- Ask before adding a dependency.

## Accounts

Signed-in visitors' saved city lists, route draft, compared trips and preferences live in their
account (Neon Postgres); everything else stays in the browser. The detail behind each rule is in `docs/accounts.md`.

- Off (no sign-in button, every `/api/auth` route 404, lists in the browser) unless
  `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` and `DATABASE_URL` are all set;
  production also needs the site's address (`accountSettings`).
- Every export of a `"use server"` file is a public POST endpoint: export only the actions
  (`accounts/list-actions.ts`, `accounts/route-draft-actions.ts`,
  `accounts/route-comparison-actions.ts`, `accounts/preferences-actions.ts`), take arguments as `unknown` and check them, and answer
  typed results, never a thrown error or the owner id (the account's fingerprint instead). Add
  an action only through `ownerActions` (`accounts/owner-action.ts`: the page's fingerprint on a
  write, the per-owner limit): each action asks `currentOwner()` first and, signed out, answers
  `{ signedIn: false }` touching nothing; each actions file's test calls every export signed out.
- A route draft write is based on the revision the browser last had and lands only while the
  account still holds it, else it is a clash; the browser's sync (`trip/sync/draft-sync.ts`)
  never sends a trip that isn't this account's, and nothing is sent or read signed out. The
  compared trips follow the same revision rule (`trip/comparison/comparison-sync.ts`); a clash
  takes the account's, with Undo.
- Signed in, a new list the account can't be reached for is held for that account only
  (`cities/held-lists.ts`); an update or remove is refused. Browser lists move only through the
  Move button.
- Never log `DATABASE_URL`, rows' contents, a draft's address or a comparison's value.
- SQL is parameterised only, every statement scoped by `owner = $1`; names clash by `nameKey`,
  never SQL `lower()`.
- Schema changes are new files in `site/db/migrations/` (never edit one applied), applied by
  `pnpm db:migrate` as the migrator; a migration must work with the code still live. The site's
  login gets only `select`, `insert`, `update` and `delete` (`pnpm db:logins`).
- Run `scripts/db-check.sh` (Docker) after changing SQL, a migration or the logins.
- Sign-in: key accounts by the `owner` field (`google:<sub>`), never Better Auth's `user.id`.
  Add an auth route only with a test that it can't set `owner`; never start a sign-in from
  server code (`auth.api` skips the Origin checks); keep `disableOriginCheck: false`.
- Reading the session is request-time: keep it behind `connection()` and a `<Suspense>`
  boundary. Server code asks `currentOwner()` / `accountState()` (`accounts/session.ts`).
- Tests: callers mock `accounts/auth.ts` or `accounts/session.ts`; the sync and list source
  get fake actions; e2e runs with accounts off.

## Site components

A component's logic and its look live in separate files, side by side in its feature
folder. For `panel-details.tsx`:

- `panel-details.tsx` puts the parts together. Each component in it gets its texts
  (`useTranslations`, or `getTranslations` when it is async), any React context
  (`use(Context)`), and everything else from one call named after it: `usePanelDetails()`
  from `use-panel-details.ts` if it needs state or effects, otherwise, when there is
  anything to work out, `panelDetailsView(…)` from `panel-details.helpers.ts`, given what
  it awaited or was handed, client or server alike. Its body and JSX only map lists to
  elements, branch on a flag or a missing value it was handed, and pass props on, handlers
  included; an inline callback that only binds a value to a handler is fine
  (`onClick={() => select(row.id)}`). No state, effects, router calls, comparisons,
  arithmetic, string building, reshaping data (the hook or view function returns it
  ready), `className` or `style`.
- `panel-details.style.tsx` holds its style components: small components named for their
  role (`PanelTitle`, `RetryButton`, not `GreySmallText`), each putting the Tailwind
  classes on one element. Differences are props (`<Bar empty />`, `<Swatch series={2} />`,
  with the class lookup in the style file), never a `className` passed in. No hooks,
  `"use client"`, `await` or data loading. Only its own `panel-details.tsx` imports it; a
  route's style file only that route's files. A look several features share is a component
  with its own style file that any file may import (`weather/weather-marks`, `shared/notes`,
  `layout/workspace-page`, `layout/page-frame`): reuse one before copying classes.
- `use-panel-details.ts` holds the state, effects, refs, router calls and anything worked
  out from them, and returns named values and handlers (`{ isOpen, open, close }`). A
  file with several components has one hook or view function per component, all in its
  one `use-<name>.ts` or `<name>.helpers.ts`.
- Other pure functions and constants go in `<name>.helpers.ts`, or the feature's existing
  module when one fits, with unit tests in `<name>.helpers.test.ts`.

`"use client"` stays on the component that has it. The `shared/ui` primitives count as style:
use their `variant` and `size` directly, and wrap one in a style component as soon as it needs
a class; library parts such as Base UI's `Popover.Popup` too. Size a primitive from a
wrapping element rather than a `className` on it, and check the result in the browser: `cn`
does let a later class win a Tailwind conflict, but a primitive's classes often sit on inner
parts a `className` can't reach (a slider's track and thumb), and its own classes are its
design. Add primitives with `pnpm exec shadcn add <name>` in `site/`
(they land in `src/shared/ui`, any hook they bring in `src/shared`); delete a new primitive's
`outline-none`, which hides the focus outline `globals.css` gives links and buttons. Route
files load their data; their markup follows the same rule. The workspace pages share
`layout/page-frame.style.tsx` (their frame and loading fallbacks); markup of a route's own goes
in `<feature>/<route>-page.style.tsx` beside its view functions in `<route>-page.helpers.ts`,
imported only by that route's files (`layout/root.style.tsx`, the root layout's, also serves
the root error and not-found pages). `site/lint/style-file.grit` checks every style file and
`component-file.grit` every other `.tsx` under `site/src` except tests and `shared/ui`. The
rest is left to review.

## Secrets and personal data

- Don't print or commit secrets. `.env*` files are git-ignored; read the `*.example` files
  for variable names. Ask before changing a real `.env` file.
- Keep personal details (names, emails, accounts) out of code, docs and commits.

## The template

skywatch shares its setup with `app-template` (locally `~/dev/app-template`), which new apps
start from. When something learned here would help any app (a fix to the tooling, hooks,
checks, deploy, security headers or sign-in, or a rule or pattern worth reusing), carry it over
to `app-template` as well: its own commit there, without this app's features, following that
repo's AGENTS.md. Say in your report what was carried over, or why it wasn't.

## Git

- Work on `main`, one logical commit at a time, with a message that says what and why.
- No AI attribution in commits or PRs (no `Co-Authored-By`, no "Generated with").
- Never push, force-push or open a PR unless the user asks. A push to `main` deploys the
  site once CI passes.
- Don't declare work done until the checks for the part you changed pass; say plainly what
  was run and what wasn't.
