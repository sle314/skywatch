# Ideas

Things to maybe do later.

- Remember the chosen number of days between visits (it resets to 10 today).
- In the comparison, use each city's own calendar day: places many time zones apart can be a
  day out from the viewer's today.
- Let the comparison and single-city views share one URL state for the city and days, not just
  the date.
- Size the small text in rem rather than px (24 `text-[Npx]` in 10 style files, such as the
  date under Compare's weekday and the forecast days' label), so it follows the browser's font
  setting; at a large font the route page's rows may then need their own layout pass.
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
