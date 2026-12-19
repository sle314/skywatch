# Ideas

Things to maybe do later.

- Remember the chosen number of days between visits (it resets to 10 today).
- In the comparison, use each city's own calendar day: places many time zones apart can be a
  day out from the viewer's today.
- Let the comparison and single-city views share one URL state for the city and days, not just
  the date.

## Route forecast

The list of towns with their arrival weather is built (see `docs/product.md`). Still to do:

- A graph with time along x (towns marked at their times) and rain, or whatever else matters,
  on y. The stops already carry their arrival and hourly forecast to draw it from.
- Advice: compare departure times across the forecast days and suggest when to leave to
  avoid the worst weather.
- Driving hours per day for multi-day trips: a list of daily driving intervals (say 4 h the
  first day, 8 h the second, 3 h the third), with overnight gaps between them.
- Show each stop's local time.
- Save a route as a city list, so it opens in the comparison too.
- In the comparison of a saved route, choose which day each place is visited, so each row
  shows the weather on the day you'll be there.
- Make the departure time optional: without one, the route is just its list of towns.
- Treat the spacing as approximate: prefer a bigger town a little further on (109 km instead of
  100 km) over a small one at exactly the spacing.
- Keep the route when switching views, as the compared cities are kept; today it resets.

## Accounts

- Google login, so city lists are saved per account in a database instead of the browser
  (a free hosted Postgres such as Neon, plus a small backend in the app).
