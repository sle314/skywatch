# Open-Meteo: the forecasts, the city search and the road's heights

Open-Meteo serves the forecast, the city search (geocoding) and the road's heights (elevation).
It is free and needs no API key, but each place asked counts against the viewer's free limit, so
the site asks only for what it shows. The rules an agent must follow are in `AGENTS.md` (Code);
this is the detail behind them. Paths are under `site/src/` unless they say otherwise.

## One client, three at a time

- Called from the browser only, through `site/src/weather/open-meteo.ts`; URLs and parsing live
  in `open-meteo.helpers.ts`.
- At most 3 requests at a time across the page, a city search going ahead of waiting forecast
  batches.

## City forecasts

- `forecast-store.ts` shares one request per place, and asks for the places asked at the same
  time (a comparison's rows) together, 20 places a request.
- A stop opened from the route asks that place's whole forecast, as a city does; so do a row's
  coming days, only once opened, one place, shared with that town's dialog.
- The route's Compare tab asks each named town, only while it is open, a lighter request of its
  own (`loadCardForecast`, `cardForecastUrl`): only the 7 variables a day card shows
  (`CARD_HOURLY`), from the viewer's today through the 15th day (`routeCompareDates`), the same
  days its stepper goes through, so moving the departure asks nothing again. At 15 days a town
  weighs about 1.07 calls rather than the full forecast's 1.6. The dates (`start_date`/`end_date`)
  are read as each town's own: never the forecast's 16th day, which a town behind the viewer's
  clock may not have yet (Open-Meteo then refuses the whole request), and a town already a day
  ahead drops its yesterday (`cardForecast`). Gathered 20 places a request per span of dates, and
  cached by coordinates and dates, so not shared with the rows' coming days, the dialogs (a town
  opened from the tab still asks its whole forecast) or the route's forecast: the tab costs as
  many places as the route has named towns, once per `FRESH_MS`.

## The route's forecast

- Asks 7 hourly variables (`ROUTE_HOURLY`): temperature, weather code, precipitation, its chance,
  wind, gusts and humidity, at or under the 10 past which Open-Meteo counts a place as more than
  one call.
- `route-forecast-store.ts` caches a route's forecast per place and UTC day, so a change to the
  departure or the hours asks only the place-days not yet held, and asks the places lacking the
  same days together. A place-day is reused for 30 minutes (`ROUTE_FRESH_MS`; city forecasts
  keep 10).
- Kept across a reload in this tab's `sessionStorage` (key `weather-route-forecast`,
  `route-forecast-keep.ts`) for those same 30 minutes, timed from when each was asked: in
  columns, about 830 characters a place-day, at most 1,350 place-days (about 1.1 million
  characters, leaving room for the trip and the list drafts in the same storage), the oldest
  asked going first. Written once per batch of answers settling together (so a few times on a long trip with
  its advice), read on the first load. Storage blocked or full: asked as before, and a refused
  write drops the record.
- As many places a request as keep an answer near 0.47 MB (`routePlacesPerRequest`: 100 over a
  few days, 28 over all 16 and the day before).
- For a route, the stops reached within the trip's whole UTC days, or left within them after a
  night, over those days and a UTC day either side (`wholeLocalDates`), so every local date the
  trip touches is whole wherever its towns are, and the Compare tab's cards on the trip's first
  and last date hold all their periods. Within the forecast's days: never past its last, and
  never before today's UTC day, whose hours before it are already over (so leaving today, as the
  advice on when to leave may suggest, asks nothing the advice doesn't hold). Without a
  departure, every stop over this hour's UTC day and the next, which hold the rest of the
  viewer's and each town's today wherever they are.
- Each request is asked in its places' own time zones (`timezone=auto`), so the answer names each
  stop's zone for its local time. Open-Meteo then reads the dates as each place's own, so a
  request asks a local day either side of the UTC days it fills (`localDatesCovering`; never past
  the forecast's last day, which it refuses), still cached per UTC day. Open-Meteo weighs a place
  by 14-day spans, so a trip's days and the four around them cost one call a place for a trip of
  up to 10 days (a 3-day trip asks 7 dates at most, a 10-day one 14), and a fourteenth of a call
  more for each day past that; the 16-day advice costs about 1.2.
- The whole 16 days only when advice on when to leave is asked.

## Calling off

A route's or a place's forecast is called off once no view still waits for it, through
`useLoaded`'s signal (`site/src/shared/use-loaded.ts`); a request shared by several places only
once none of them is.

## The road's heights

- The stops' altitude and the road's profile in the graphs come from the Elevation API, 100 points a
  request, asked only for the chosen route and only once Altitude is ticked in the graphs or
  moved onto the stops' rows (`trip/graph/use-ask-heights.ts`, `trip/graph/route-heights.ts`).
  Heights already kept for the route are used whatever is ticked, as they cost nothing.
- A road's heights never change, so a full answer is kept in this browser for good
  (`localStorage` key `weather-route-heights`, `trip/graph/kept-heights.ts`): per route, keyed by
  a hash of its samples, the 150 routes last used (about 180 KB at most). The same route asks its
  heights once, across reloads and visits. Storage blocked or full: the heights are asked as
  before, and a refused write drops the record so it never holds space the lists need.
- Asked at the route's points `heightSamples` keeps, one every 3 km, spread so a route never asks
  more than 300 points (3 requests).
- A failed request is asked once more, and its points' heights are otherwise unknown; the points
  between are interpolated by `withHeights`.

## Tests

Unit tests use fixtures or fakes. e2e serves `site/e2e/fixtures` with `page.route`
(`site/e2e/open-meteo.ts`) and never reaches the network.
