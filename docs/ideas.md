# Ideas

Things to maybe do later.

- Remember the chosen number of days between visits (it resets to 10 today).
- In the comparison, use each city's own calendar day: places many time zones apart can be a
  day out from the viewer's today.
- Let the comparison and single-city views share one URL state for the city and days, not just
  the date.
- Give the route and Lists pages a layout pass at a large browser font (40 px on a phone): the
  folded settings line wraps a word a line beside Edit, the highlight choices and stop rows run
  past the card, and a list card's buttons and summary run off its edge.
- Go through the code for reuse and repetition: components, style components and helpers that
  do the same job in several places (or nearly), and could be one shared piece, without
  merging things that only look alike.

## Route forecast

The list of towns with their arrival weather, a graph of it, and advice on when to leave are
built (see `docs/product.md`).
Still to do:

- Show each stop's local time.
- Drop `towns` from the `/api/towns` answer once no open page can still be running the
  script from before `candidates` (one release after it).
