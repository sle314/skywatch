# Ideas

Things to maybe do later.

- Remember the chosen number of days between visits (it resets to 10 today).
- In the comparison, use each city's own calendar day: places many time zones apart can be a
  day out from the viewer's today.
- Let the comparison and single-city views share one URL state for the city and days, not just
  the date.
- A city forecast's missing chance of rain reads as 0% (`parseForecast`), as the route forecast's
  did before it kept it unknown; the far end of the 16 days then looks drier than it is.

## Route forecast

The list of towns with their arrival weather, a graph of it, and advice on when to leave are
built (see `docs/product.md`).
Still to do:

- Show each stop's local time.
- Drop `towns` from the `/api/towns` answer once no open page can still be running the
  script from before `candidates` (one release after it).

## Accounts

- Google login, so city lists are saved per account in a database instead of the browser
  (a free hosted Postgres such as Neon, plus a small backend in the app).
