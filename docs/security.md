# The content security policy

The policy lives in `site/next.config.ts`. The rules an agent must follow are in `AGENTS.md`
(Code); this is the detail behind them.

## What it allows

- The browser loads only from this site, Open-Meteo's two hosts (`connect-src`), OpenStreetMap's
  tiles and Google's account pictures (`img-src`).
- Google's account pictures are `lh3` to `lh6.googleusercontent.com`, named one by one, as other
  `googleusercontent.com` hosts serve what users upload.
- A form post may lead only here.
- An outside host the browser must reach goes into the matching directive.
- The map's needs (the tile host, `data:` images, Leaflet's inline styles) are in `docs/map.md`.

## Inline scripts

Scripts are allowed `'unsafe-inline'`, as prerendered pages can't carry a nonce. So the policy
limits where content loads from but doesn't stop an injected inline script: escaping still has
to.

## Tests

Every e2e test fails on a violation on any of its pages (`site/e2e/csp.ts`), as `page.route`
answers only after the policy allows a request.

- Import `test` from `e2e/csp.ts`.
- A browser context a test makes itself needs `watchCspViolations`.
- A page or context a test closes itself needs `flushAndClose`.
