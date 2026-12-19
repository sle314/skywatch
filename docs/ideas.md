# Ideas

Things to maybe do later, one line each.

- Remember the chosen number of days between visits (it resets to 10 today).
- In the comparison, use each city's own calendar day: places many time zones apart can be a
  day out from the viewer's today.
- Let the comparison and single-city views share one URL state for the city and days, not just
  the date.

## Route forecast

Weather along a trip (e.g. Zagreb to Portugal), to pick the day and time to travel.

- Settings: start and end place, start date and time, and the spacing between towns on the
  route in km.
- Route: from a routing service; when it offers alternatives that make sense, a picker for
  which one to take.
- Towns: one every N km along the chosen route, each with the time the car gets there.
- Forecast: each town's weather at its arrival hour, as a list and a graph with time along x
  (towns marked at their times) and rain, or whatever else matters, on y.
- Advice: compare departure times across the forecast days and suggest when to leave to
  avoid the worst weather.

## Accounts

- Google login, so city lists are saved per account in a database instead of the browser
  (a free hosted Postgres such as Neon, plus a small backend in the app).
