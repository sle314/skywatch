# The route's map: OpenStreetMap tiles

The route's map uses OpenStreetMap's tiles: free, no key, under its tile usage policy. The rules
an agent must follow are in `AGENTS.md` (Code); this is the detail behind them. Paths are
under `site/src/` unless they say otherwise.

## Loading

- Loaded by Leaflet in the browser only from `site/src/map/osm-tiles.ts`'s one URL.
- Leaflet is imported only by `trip/map/route-map-canvas.tsx` and its hook, reached through
  `next/dynamic` with `ssr: false` in `route-map.tsx`, as it reads `window` as it loads.
  `trip/leaflet-imports.test.ts` checks.
- Its tile layer's health is a typed result judged by the latest tiles answered
  (`osm-tiles.helpers.ts`).

## The tile usage policy

- The attribution, OpenStreetMap's alone (Leaflet's English prefix is off), stays visible on the
  map.
- The map is mounted only while the Map tab is open, and nothing prefetches tiles, raises
  `keepBuffer` or caches them for offline use.
- The Referrer-Policy must keep sending the origin, as the policy asks for a Referer.

## Content security policy

The policy (`docs/security.md`) allows the tile host and `data:` in `img-src` (Leaflet blanks a
cancelled tile with a data: image), and Leaflet's inline styles.

## Tests

e2e answers the tile host with `site/e2e/fixtures/tile.png` in `fakeRouteApi`
(`site/e2e/routes-api.ts`) and never reaches it.
