# Routing and towns for the route forecast

The route forecast needs a route between the places picked and the towns along it. Both come
from outside services reached through the server only. The rules an agent must follow are in
`AGENTS.md` (Code); this is the detail behind them. Paths are under `site/src/` unless they say
otherwise.

## Provider-neutral interfaces

- `site/src/routing/provider.ts` holds the interfaces: `RoutingProvider.findRoutes` and
  `PlaceFinder.nearestTowns`, answering the app's own types (`routing/types.ts`).
- Each service is one server-only adapter in `routing/providers/`. Its request and answer shapes
  stay in there, with its limits.
- `provider.ts` picks one from `ROUTING_PROVIDER` / `PLACE_FINDER`.
- To add one: write the adapter (and its `.helpers.ts` and tests with a fake `fetch`), register
  it in `provider.ts`, and add a recorded answer to `provider.test.ts`, whose contract test checks
  every registered adapter's output.

## Routes: GraphHopper

- Key `GRAPHHOPPER_API_KEY`, never sent to the browser or logged.
- Every search costs credits, so routes are only fetched on "Find routes" or a shared link.
- Never asked for elevation: the heights come from Open-Meteo (`docs/open-meteo.md`).

### Legs

- A search through more points than `GRAPHHOPPER_MAX_POINTS` (the plan's points per request, 5 by
  default) goes in legs, each starting where the last ended: the first alone, then 3 at a time,
  under one 50 s deadline, stitched into one route by `graphhopper-legs.helpers.ts`.
- A leg costs 1 credit up to 10 points (more: points / 10, rounded up).
- A first leg refused for too many points teaches the adapter the plan's number for the
  instance's lifetime, once a search with it goes through, logged as
  `routing_plan_limit_lower`.
- The request's signal calls the remaining legs off once the visitor leaves.

### Credits and limits

- `/api/routes` allows each IP 40 credits an hour. A search is charged what
  `RoutingProvider.credits` says it costs (2 between two places, as they ask for alternatives),
  and refused uncharged past it (and always when it costs more than the whole 40).
- Before a retry with the plan's smaller legs, the adapter asks the handler's `canSpend` for what
  it would spend beyond that price, answering `tooMany` when the hour can't pay for it. The
  handler charges afterwards what the search reports it spent (every leg asked) beyond what it
  was charged.
- Counted in memory per server instance, not globally.
- GraphHopper's own daily limit (answered as `quotaExceeded`) holds beyond it, and a firewall
  rule at the host can limit on top (its own 429 page reads in the browser as `tooMany`).
- The IP comes from `x-real-ip` / `x-forwarded-for`, which Vercel sets and a client can fake on a
  host without such a proxy.

## Towns: GeoNames by default

- No service: a list of the world's places of 5,000 people or more, bundled at
  `routing/data/towns.tsv` (CC BY 4.0), read once per server instance.
- `scripts/towns-data.py` at the repo root rebuilds it (see the root `README.md`).
- Credited under the stop list, as Overpass's OpenStreetMap data is when chosen: each adapter
  names its `source`.

### OpenStreetMap Overpass

- Stays selectable with `PLACE_FINDER=overpass`: free, no key, fair use.
- One request per route and spacing, a generic User-Agent, at most one retry.
- Routes up to about 1,250 km at 25 km spacing, as one query holds at most 200 samples, taken
  every quarter of the spacing. GeoNames has no such limit.

## The browser's side

- The browser reaches the routing and towns services through `/api/routes` and `/api/towns`.
- `/api/towns` allows each IP 120 lookups an hour, counted the same way; POST, never cached on
  the server.
- `routing/route-api.ts` keeps answers for the session.

## Tests

Tests never call them: unit tests fake `fetch`, e2e answers the browser's calls to `/api/*` with
`page.route` (`site/e2e/routes-api.ts`).
