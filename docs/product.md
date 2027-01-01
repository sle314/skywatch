# Skywatch

## The brief

A quick weather app: add as many cities as needed (no limit), and see the forecast for as many
days ahead as the forecast service offers. It uses [Open-Meteo](https://open-meteo.com/)
because it is free. The look matters less than being able to see the weather at five times of
each day for each place, and to choose which days to show: the next 10 days by default, fewer
or more on request.

## North star

People know the rain, snow and temperatures coming in the places they care about.

Measured by: people who view a loaded forecast for their saved cities each day.

## What it does

- **Route forecast** (the start page, `/`): the weather along a drive. Choose a start, a
  destination and optionally places to pass (up to 48, each added by search, moved up or down
  and removed with its buttons, a click on its name swapping it for a search in its place to pass
  another place there (Escape or a click elsewhere keeps it), a screen reader told each move, and passed in the order listed,
  past 5 a note saying to check that order; Swap reverses them with the ends), the departure (the next full hour by default;
  optional: without one the route is its list of towns, with no times, and its graph the weather now) and how far apart
  the towns are (25 to 200 km, 50 by default), then find routes (a chosen place's name, like its
  Clear, swaps it for the search; once a route shows, changing the places says under them that
  they aren't searched yet, with a Search button, as nothing searches by itself). Up to three alternative routes
  (one when passing places) show as routes to choose from, in a row (distance, driving time, the roads that set each
  apart, the countries crossed);
  for the chosen one, towns about every N km are listed, spread evenly between the start, each
  place passed, each night and the end (each within 25% of N from its even spot, a bigger town a
  little further preferred over a small one on it, a km mark where none is near; never closer
  than a third of N to the next of those), each with its km (from the second day, into its day
  beside into the trip, "60 km · 200 km from start") and the time the car gets
  there (by the stop's own clock once the forecast has told the zones, a stop past it going by
  its country's where the stops known there share one; one in another zone than the start's says
  so small under its time, "13:25 Zagreb" (in full on hover and to a screen reader), one whose zone can't be told that its
  time is the start's (in a country of several zones, a stop borrows only a known stop's within
  150 km); the night's line, booking dates and the graph's times go by the same clocks, the graph's days
  by the start's; the
  departure and leave times set stay in the viewer's clock, which the note under the list names) and the forecast then. A row
  shows only the time, the place, its km into the day, its night and bed buttons, the condition
  with its icon, the temperature, the rain in mm where it rains and the red icon of each kind of
  weather watched for that is met; its chevron opens the rest in place (km into the trip, height, chance of rain, wind, the weather watched for in
  words), each row on its own. That split is the default. With a departure, "Leaving on", by the list, moves it to another day at the same time without opening the settings (a day outside the forecast is put back on leaving the field, saying so); each day's header has its leaving time. Row fields, by the list, ticks which of those parts (country, km today and from the start, height, the
  condition, rain, chance, wind, the start's time, the watched-weather icon) the row shows, the
  rest waiting in its details, which then list only what the row has (no chevron with none);
  the time, place, weather icon, temperature and night and bed buttons always stay; without a
  departure the weather and time parts are dimmed, as there are none to show. The choice is
  kept in the browser across trips and, signed in, in the account, so it follows the visitor to
  another device (the account's wins when the page opens, unless they tick meanwhile). The mm or
  the chance is left out where the forecast gives none. Each stop's name opens its forecast in a
  dialog, the Single city view with the hour the car gets there marked (and the next
  morning's leaving hour at a night's stop): the hours in the town's own clock, the arrival in
  the town's with the viewer's beside it when they differ. A calendar button near the end of each
  row's line, before its details' arrow (on km marks too), opens that town's coming days under the row: small dated cards side
  by side, scrolled sideways or by arrows at their ends, opening on the day the car gets there
  (its card ringed and tagged "Arrive 12:28"), the town's own today tagged and faintly ringed; a
  card opens that day in the town's dialog. Rows open on their own, so several towns' days can
  be compared one above another, each card saying its date; nothing is fetched for a closed row.
  Arrivals past the 16-day forecast say there is no forecast yet. With a departure, each day of driving shows
  a line under its heading summing up its weather, which opens a small strip folded away at first: its stops' temperature as a line over their rain as bars
  (snow hatched), across the day from the morning's town in the hour it is left, on one scale shared by every day so a cold or wet day stands
  out, its scale's warmest and coldest figures on its left, the rain's top on its right and the
  day's first and last hour under its ends, summed up in that line ("8 to 13 °C, 2.4 mm at Milan", "(snow)" or ", snow at Brenner"
  for snow; "; forecast until Lyon" when the forecast stops partway through the day; for a day past it, saying there is no forecast yet). With a departure,
  "Highlight" under the routes, over every tab (Cities marks nothing; while some of the trip has a
  forecast, and while a route's towns first load; while they reload it stays as it was, so the
  tabs under it hold still), ticks the weather to watch for: rain (drizzle, rain, showers and
  storms by the condition shown, or 0.1 mm or more of rain), snow, ice (freezing rain, rime fog, or rain at 0 °C or colder), strong
  wind (gusts or the wind itself over 50 km/h), fog and heat
  (30 °C or more). Each stop whose weather on arrival brings a ticked kind gets a red bar down
  its left edge and the red icon of each kind it brings (the checkbox's icon) followed by the
  words, how strong included ("Rain and strong wind (gusts 65 km/h)"), on its line while the
  watched weather is one of the line's fields, else in its details; a later day's first
  row, the night's stop, is judged at the hour it is left that morning ("Rain on leaving"). Each day's header
  counts them on a line of its own, each kind's red icon and its count (read out as "3 stops with
  rain and 1 stop in fog"; nothing when none; "forecast until Lyon" after them when the forecast
  ends within the day), and its strip marks
  each run of them, stops one after another, with a tinted band headed by an icon for each ticked
  kind met in it, its bars keeping their own colours. Nothing is ticked at
  first; the ticks are kept in this browser across trips and, signed in, in the account, as the
  row fields are. The whole trip is in the
  address, so it can be bookmarked and shared; a shared link finds its routes by itself. The
  trip is kept between views and visits, like the cities (a departure the forecast no longer
  covers moves to the next full hour), and, signed in with Google, in the account, so another
  device opens on it; one whose routes the page doesn't already hold (a new visit or tab)
  comes back in the form, "Not searched yet", until Find routes, as only that or a link with
  the places searches routes. Signed in, opening the route view shows the account's trip when
  it changed since this tab (a new tab: this browser) last had it and the trip here didn't, nor
  were places picked here but not searched (its places waiting for Find routes; New trip on
  another device empties the view); a trip changed
  here since, signed in, is sent instead, and so is a link or a list opened as a route. When the
  account's trip changed on another device as well (or another tab), a notice above the settings
  says so ("This trip was changed on another device.", or "cleared"), nothing here is sent until
  the choice, and Keep this trip sends this one while Use the other shows the account's (its
  places waiting for Find routes) and drops the change made here; the same change on both is no
  question. A reload asks again. Signing out leaves the trip in this browser and forgets it was the
  account's, so changes made signed out stay here: a trip the account doesn't have here (kept
  through signing out, or left by someone else) is neither sent nor replaced by the account's
  trip, but it is sent whole once changed signed in, or when Sign in was pressed from its tab to
  keep it and it is unchanged on the way back (a Sign in cancelled forgets that); an otherwise
  empty view shows the account's trip. A change that can't reach the account (offline) is tried
  again while the page is open and sent at the next opening, unless the account's trip changed
  meanwhile, which asks as above. New trip starts over (signed in, on
  every device; signed out, in this browser only); on a trip that isn't the account's it only
  clears this browser, and the account's trip shows. The settings span the top of the page and
  the results follow it full width, the days up to four side by side on a wide screen. Once the routes are found, the settings fold
  into one line telling the trip searched ("Zagreb → Lisbon · Sat, Dec 19, 10:00 · 8 h a day · a
  town every 50 km"; ending "· changes not searched yet" while places picked aren't searched,
  which also keep it open as routes load, after a reload too), which Edit (or a click anywhere on the line) opens again and closes;
  they stay open on an empty page, while searching
  and after a failed search, and stay open once found when entered during the search. Load route, beside Find routes, lists
  the routes saved (lists kept with a route's settings, below) and opens the one picked in place
  of the trip, as Open route on the Saved page does. Refresh forecast, in the row beside the routes,
  asks the route's forecast again however recently it was asked (it is kept in the tab and
  for 30 minutes across reloads), for a page left open a while, showing the forecast held until
  the new one is in and when it fails; nothing else is asked again. Save route, filled as the main action in the row beside the routes, keeps the named towns (not
  km marks) as a saved route, each place on the day it is reached in the viewer's calendar and the
  departure date as its first day (without a departure, on its day of driving: all on day 1
  when driven without stops); Open in Compare cities then loads it as the cities, on that
  first day, as opening it from the Saved page would; a place reached past day 100 goes on day 100.
  The list also keeps the route's settings (the places to pass, nights, hours, departure, later
  days' leaving times, spacing, the route chosen and the weather ticked), so Open as route brings
  the same trip back; settings too long to keep (past 16,000 characters) are left out, the dialog
  saying so, and the towns are saved. For a route opened from a list (Open as route) or saved
  as one in this tab, the dialog also offers Update "name" between the same ends, as Compare's
  Save does, for a list that keeps route settings (one without, its towns chosen by hand, is
  only saved as new), saying "Opened from name" when it was: "No changes" until something
  changed (said to a screen reader as why Update is off, as is a wait while the lists are read
  or saved, and lists held in this browser), a warning and a confirm when the list was
  changed elsewhere since, and, while the route still leaves on the date it opened with, the
  list's own first day kept (a date beyond the forecast isn't replaced by the forecast's last
  day) and its ticks kept until they are changed. An Update that finds the list gone says so;
  one that finds the account out of reach, or the list no longer between the same ends or
  keeping settings, says that instead. New trip forgets the list.
  A route of more than 250 towns can't be saved (choose a wider spacing).
- **Comparing trips**: the Compare menu beside the routes adds trips built from the one shown
  (Next day, Next 2 days, 2 h earlier or later, Other routes, Nights by hours, Fewer or More
  hours a day, No nights, Add a copy) or New trip, each off with the reason when it can't add
  one (already compared, outside the forecast's days, no departure, five trips). Up to five
  trips sit side by side in the Trips tab, one column each, labelled by how they differ from
  column 1 ("Leaves Sun, Dec 20", "Route 2 · 6 h a day", "Same as trip 1"), the trip the route view shows outlined ("Editing
  above"). Each column has Use this trip, which keeps that trip alone in the route view and
  ends comparing (Days tab; Undo brings the columns back, letting the trip go with its own Undo
  if another trip opened since fills them), Edit places & dates on the others, which
  shows its trip above instead (the columns stay put, only the outline moves; Back selects the
  one before again), both off with the reason while places are typed but not searched, the trip
  shown waits for Find routes, the column's routes aren't in or its departure is stale, and
  Remove (Undo in the status line brings one back; Back to a removed trip keeps the trip shown as
  a column): on the trip shown it shows its nearest
  neighbour in its place (the address replaced, not pushed), off while places are typed but not
  searched, or while that trip's routes aren't in or its departure is stale. Stop comparing
  closes them all (Undo too). Each column's days have the Days tab's hours and leaving-time
  fields and a moon on every stop in its stops list, changing that trip alone and searching
  nothing (an edit keeps the status line's Undo). New trip keeps the trip shown as a column and adds an
  empty one ("Choose places above", with Cancel back to the trip before: off, saying why, while that trip's
  routes wait for Find routes, when Stop comparing keeps it as a column rather than searching
  it); it is off at five.
  Each column sums its trip up on the same lines, side by side: leaves, arrives, door to door,
  driving, days and nights, distance, how bad the weather is per hour of driving, the time
  driven in rain or snow, how many stops meet each kind of weather Highlight offers, rain,
  temperatures and how far the forecast reaches; an untimed trip says "No departure" and shows
  only its driving, days and distance. A Best tag marks the clear winner on the weather, rain
  or snow, door to door, driving and days lines. One trip is picked best overall, weather
  first, then less driving in rain or snow (30 min or more), then door to door (an hour or
  more), then fewer days: its column says "Best overall" with a star, and a sentence above the
  columns says why, names the worst of three or more when its weather is clearly worse, and which
  trips can't be weighed; trips about even get no star and the sentence says so (while no two
  trips can be weighed, it names each line's winner instead); nothing is marked while a column loads, where every trip ties, or for a trip that
  can't be measured (failed, not searched, stale, and on the weather and time lines untimed or
  past the forecast's reach). A compared trip leaves at a fixed time, so a departure
  gone stale says "Already left" or "Past the forecast" with Move to next possible day, and one
  under way since the forecast's first hour says when it left. After a reload, the other columns wait for Find routes for n trips (it
  says how many searches that costs). Opening a trip (Load route, a link) keeps the one it
  replaced as a column while there is room, else says so with Undo. The compared trips are kept
  per tab and in this browser and, signed in, in the account: one comparison per account, the
  account's taken at each opening, with Undo when it replaces columns shown.
- **Tabs** (in the route view, once routes are found): Days (the stops, the default), Graphs,
  Map, Trips while comparing, and Cities (the route's named towns, as Save route would keep them, in Compare
  cities' view, unsaved: the day stepped to and days chosen there last until the route's towns,
  days or first day change, and are never saved or put in the address; drawn from the route's
  own forecast, so it asks nothing more: each town shows its own day of the trip, the stepper
  holding the trip's first day; after "Same day for all" it steps through the trip's days only,
  from today, and "Visit on" offers only those; a town on a day off the trip says "Not among the
  trip's days"; an untimed trip shows every town on today, with a note asking for a departure,
  and no "Choose days"; a town's name still opens its whole forecast), under the Highlight
  checkboxes, which stay put whichever tab is open. The open tab is in the address
  (`&view=graphs`, `map` or `compare`), so a link, a reload and Back keep it, each choice a step
  Back goes through (Back to an earlier tab also goes back to the trip as it was then: a route
  picked or a setting changed since is undone); a change to the trip keeps it, coming back through the Route link reopens
  it, and New trip forgets it. Between the tab list and the tab, one place says what still
  loads or failed (the towns, the forecast, the road's heights), each failure with its Try
  again where trying again can help.
- **Graphs** (the Graphs tab; it says when the forecast holds none of the trip's days): as wide
  as the page, the panels ticked under Show (Temperature and Rain at first;
  none ticked, only the caption and the table), one under another: the temperature at each stop as a
  line, the rain as bars (snow hatched), on one time axis
  where each night is a narrow band named for its town and, driving without stops, midnight
  starts a new day. Its caption sums it up ("Wettest: 2.4 mm at Milan, Sat 15:00; 4 to 12 °C",
  ending "; forecast until Lyon" when the forecast stops short of the trip's end, and "; 2 stops
  without a forecast" when stops before that are left off, speaking then only for the stops
  shown; never saying dry while a stop's rain amount is unknown), and "Show as
  table" lists the same figures per stop. Without a departure it shows each stop's weather for
  the current hour along a km axis (each town named with its km from the start), from today's
  forecast for every stop, its caption opening "Weather now, not when you get there:" and naming
  the wettest stop without an hour; the table gives each stop's km instead of its arrival.
  Altitude, off at first, adds the road's height as a panel under the weather on the same axis,
  its highest point named; ticking it asks the road's heights, the panel showing once they are in. The choice is kept in the
  browser; the table lists every figure whatever is ticked. With a departure, each run of stops
  bringing weather ticked under Highlight gets a tinted band down the panels headed by each kind's
  icon, as on the days' strips: a night's stop judged on arrival, then on leaving at the night
  band's far side, a run never crossing a night.
- **Map** (the Map tab, so no map is loaded before it is opened, and the map going when another
  tab opens, its view kept for the same routes): the route on OpenStreetMap's map, every route found drawn, the
  chosen one solid on top and the others faint and dashed, framed to fit on first opening and on a
  new search (choosing another route, panning, another tab or another page and back keeps the
  view, as does going back to the last search the map showed). Each stop is a pin showing
  its weather on arrival with its row's icon (past the forecast a hollow dashed disc; without a
  departure or before the forecast is in, a plain dot), the start, places passed and destination
  bigger with a ring, nights with a moon, and a stop meeting weather ticked under Highlight (on
  arrival, or at a night's stop on leaving the next morning) ringed red with a warning badge,
  raised over its neighbours and shown further out than other towns, as many as stand apart;
  under the map a legend names
  only the marks it shows, and only the ticked weather some stop meets ("Watch for: rain"). Its name and time show on hover or keyboard focus, and
  pressing it opens the stop's forecast as its name in the list does, focus coming back to it.
  Zoomed out too far for the towns to stand apart, only the start, places passed, nights and
  destination show; zooming in brings the towns and km marks back. Tab goes through the shown
  pins in route order, the map moving to show the one reached. Scrolling over it scrolls the
  page until it is clicked or focused; then the wheel zooms, as do pinch, double-click, the + and
  − buttons and the + and − keys, and the arrow keys move it. On a touch screen a finger scrolls
  the page over it until it is tapped; then one finger moves it and pinching zooms it. With
  reduced motion asked for, it zooms and stops without animating. "Skip the map" jumps past it. In
  the dark theme the map is darkened, the line keeping its colours. When the map's images can't
  load (none of the latest loading), it says so and still draws the route; when the map itself
  can't load, it says to reload; when the forecast can't load, a note under it says so and
  points to Try again above the map.
- **When to leave** (in the route view, in the row beside the routes, working once the stops are
  listed; pressed again, it closes the advice): "When to leave?" asks for the
  whole 16-day forecast at every stop, once, and compares departures every 2 hours from 06:00
  to 20:00 on each day whose whole trip (with its days of driving) the forecast holds, by the
  weather on the way: rain weighed by its chance (by its amount alone where the forecast gives
  no chance), snow and freezing rain counting double, storms, strong wind and fog added, each
  stop for the driving time it stands for. It names the best departure (the earlier on a tie),
  the best on each of the next two other days, and where the departure set ranks, or that it is
  the best, or about as good (close to the best and the same word on its weather), or that its trip runs
  past the forecast or reaches an hour the forecast leaves out or gives no rain amount for,
  which no departure is compared on; "Leave then" sets that departure.
  Without a departure, the same advice without a rank. Nothing is asked until pressed.
- **Driving per day** (in the route view): without it, arrivals assume no overnight stops. List
  the hours driven each day instead (0.5 to 16 h each, up to 14 days, the last repeating for
  later days, say 4 h, then 8 h a day): each night is at the town nearest the day's hours,
  whatever its size (the places passed and the destination counting as towns), from half (or
  the last hour) to one and a half times them; only with no town that near, at a km mark at the hours
  (where a ferry boards rather than on board, or where it lands for a day that boards it
  within 10 km of its start; GraphHopper marks the ferries). No night is on a crossing (at a
  town on an island beside it), nor within 10 km of the start or the destination, nor a km mark
  within 10 km of the next night or the destination.
  A day within its hours and a tenth of the destination drives on to it; one further from it
  stops for the night short of it, so the last day is split rather than stretched. A night is never past
  a chosen one. The other stops are spread evenly between each day's start and its night, the
  spacing starting again from each night, so changing the hours moves them too (one new
  forecast request, no new route or town search). The night is spent there. Each day of a
  timed trip of several days has "Leaves at" in its header: day 1's is the departure's time
  (changing it moves the departure within its date, as the departure field would take it), and
  each later day up to day 14 leaves at the departure's time of day unless set to its own (kept
  in the address as `leave=`, by day number, a time for a day past the trip's last dropped when
  one is set; cleared, it follows the departure again). A day leaves at its time on the date
  after the day before's (the date that day was planned for, or a ferry's arrival), never before
  the day before left, or 6 h after arriving if that is later (the header then says when it
  really leaves, "after a 6 h rest"), or, after a day that crossed by ferry, its rest had on
  board, on arrival if that is later. The stops are split into a section per day
  ("Day 2 · Sun, Dec 20", or "Day 2" without a departure), side by side as the results get
  wide enough and stacked on phones, each with its from → to, then one line with its hours, when
  it leaves and when it arrives, then its km and driving time. Each stop's row tells the road's
  height there once the heights are asked (from the road's heights, asked of Open-Meteo's free
  Elevation API every 3 km along the chosen route, further apart past about 900 km, at most 300
  points, 3 requests, only for the route shown and only once Altitude is ticked in the graphs or
  moved onto the rows; kept in the browser for good, so a route asks them once, and shown for a
  route already kept whatever is ticked; while they load the status under the tabs says so, and if
  they can't be loaded it says that with a Retry, the stops listed without heights), and the day ends with
  "Night in Lyon" with the next morning's departure at its foot; under it, "Stay:" and links to look for a bed there on Booking.com, Google Maps and
  Airbnb (opening in a new tab, Booking.com and Airbnb with that night's dates: in on the
  arrival's day, or the day before for an arrival before 06:00, out on the leaving day; at a km
  mark, Google Maps alone, near its spot; none where the car drives straight on); the next day
  opens at that night's stop, in the weather it is left in. Rows show the date where it changes
  within a day. A trip of one day is a box like any day, headed "Day 1", with its route,
  driving, leaving time and hours per day (blank for non-stop). Each day's hours can be changed
  on the day: the other days keep theirs, and day 14, the last the address keeps, sets every day after it
  (later days show "8 h, as day 14"); on a one-day or non-stop trip the input sets every day,
  and blank drives without stops. From day 2, each day's header has "Join day 1" (the day before's
  number) beside its title: it drops the night between the two days, a chosen one included, and
  sets the day before's hours to cover both (rounded up to the half hour, so it reaches where the
  later day ended, or a town up to an hour past it when that day ended by its hours; hours set
  longer stay when the joined day ends at a chosen night or the destination), the days after
  keeping their hours and their leaving times moving back a day. When the joined day's hours
  would reach the destination, the short last day after it is taken in too. Without hours, only
  the night goes. A join that would drive more than 16 h stays, dimmed, saying why ("Can't join days 1
  and 2: together they'd drive 17 h 10 min, more than 16 h a day"), and none is offered past day 14 on a trip with hours.
  Focus then goes to the joined day's hours; the change replaces the address, as an hours edit
  does. The hours are in the address, written after a short pause in typing, on leaving the hours
  or pressing Enter (a day left blank is dropped on leaving the settings' editor, and puts its
  hours back in a day's header), and the settings say how many days the trip takes past those
  listed ("then 8 h a day, 2 more days"). Above the settings' rows, "Travel for [3] days" writes
  the same hours for each of those days (1 to 14): the fewest half hours from the
  trip's driving shared out, rounded down, that make it take no more days than that, as nights
  snap to the nearest town (and, when that takes fewer days, the most hours below it that take
  exactly that many, as sparse towns stretch a day); the rows then show them, each still
  editable, and hours and leaving times past the last day go. When that takes fewer days it says so, and why ("Spread over 2
  days: the route is too short for more", or "as near as the towns to stop at allow"); more than
  16 h a day (naming the nights chosen when there are any), or fewer days than the chosen nights
  need, is refused, saying why. What it came to shows until the trip changes. The days typed are
  spread over as the hours are written: after a short pause in typing, on leaving the field or
  pressing Enter (text that isn't 1 to 14 days says so and spreads nothing; clearing the field
  drops a wait). Typed before the route is found (in the starting form), it says at once it will
  spread once the route is found and does so then, so Find with no hours typed still gives that
  many days, for the places searched next (kept in this tab only, not the address; dropped by an
  hours edit; New trip clears the field); the route's forecast waits for it, so only the spread days' stops
  are asked.
- **Breaks** (in the route view's settings, under Driving per day): arrival times include a break
  of some minutes after every so many hours of driving, counted afresh each day, none on
  arriving just as one falls due. How often one stops is one's own, so the setting is kept in
  the browser across trips (and in the account, signed in), not in the trip's address: 15 min
  every 2 h until changed (every 0.5 to 12 h in half hours, 5 to 180 min in steps of 5), or
  off. Driving times themselves are GraphHopper's, from each road's usual car speed without
  traffic. The hours per day count driving only, so breaks move a day's arrival, not its night;
  a day's line says its breaks ("8 h 5 min driving · 1 h breaks"), and the note under the stops
  says what the times include.
- **Share a day** (in the route view, once a day has weather): a Share button at the end of each
  day's heading makes a picture of that day, drawn in the page itself with no outside service: always light, 1080 px wide, with the day's
  title, route, driving and times, the weather watched for when anything is ticked, its strip,
  and its stops (km marks left out while enough towns are named; past 18 stops, the first,
  last, nights, the places chosen to pass and every stop with weather watched for are kept, then
  the rest spread evenly up to 18, and "+12 more stops" says how many went; a row in another
  time zone carries the start's time under it), then the credits Open-Meteo's and the towns' licences ask for and when it was made.
  On a phone or tablet it goes to the share sheet as a PNG; elsewhere it downloads. When drawing
  takes longer than the phone allows a share after a tap, the button turns to "Picture of day 2
  ready: share it", and the next tap opens the share sheet at once. A picture that couldn't be
  made says so under the button.
- **Chosen nights** (in the route view): each town, place passed or chosen place in the stops has a
  moon button to spend the night there, and "Add a night at…" searches a place not listed. A
  day ends at the next chosen night when it is within 16 h of driving, even past the day's
  hours; a night further off leaves the day as the hours make it, and the hours split the rest
  (without hours, the trip drives on between the nights). The day's footer, and its row in the
  settings ("Ends at Lyon: 7 h 40 min"), offer to remove it, and a day that drives to it more
  than a tenth past its hours (past 16 h without hours) says so ("Long day: 9 h 10 min
  driving"). From day 2, each town, place passed or chosen place inside a day (not its first
  row, the night's stop it leaves from, nor its last, which the header's join covers) has an
  arrow button, "Move Lyon and the stops before it into day 1": the day before then ends there
  with its night chosen, the night that ended it dropped, and its hours grow to reach it when
  they fall short (rounded up to the half hour, so it isn't a long day; from day 14 on the hours
  stay, as day 14's repeat), the day keeping its own hours from there. As a chosen night ends any
  day within 16 h of its start, a day before that ends by its hours would otherwise run on to the
  new night: the first stops of such days get their nights chosen too, so every day before keeps
  its end (no button where one is a km mark). Like the moon, it is off while too few nights are
  left for those it chooses, the one ending the day before giving way, and on a trip with hours
  a stop more than 16 h after the day before's start has none. Focus goes to the moved stop's moon. Nights
  are kept by place in the address (a `night=`
  each, up to 14), so they hold across spacings, route alternatives, places to pass added or removed
  and a swap, and are dropped for a new start or destination; a place found by search beside a
  town of its name within 5 km (or a place passed, when it is that place) is that
  stop, one nothing stands for gets a stop of its own, and one more
  than 25 km off the route, or within 10 km of its start or end, ends no day and says why.
  The driving note names them ("Nights at Lyon; otherwise drives 8 h a day…"), and a saved
  list puts each place on the day it is reached with them. No route search is made for any of
  this, except Sleep elsewhere: beside the moon (where another night can still be chosen, or
  the stop's own is), a bed button opens a dialog to search a town. A town off the route (more
  than 5 km) asks "Pass through it and spend the night there?", and only its Find the new route
  button searches again, the town becoming a place to pass, put where it meets the route, with a
  night there instead of the stop's, as a new page, so Back brings the trip before it back; the
  question says so when it drops place changes in the form not searched yet. A town on the route
  has its night chosen with no search (none added when another stop's night is already there). A
  town meeting the route within 10 km of the trip's start or end, on it or off it, is refused, and
  so is one off the route when the trip already passes 48 places. Back, Close and Escape never
  search.
- **Compare cities** (`/compare`; the start page before the route view, so an old link with a
  day opens it): every city's forecast for the same day, stepping a day at a time (the same date
  on each city's own calendar, so a link means the same day to anyone; a city already a day
  ahead, where the viewer's today is over, shows its own today, saying "Already Sun, Dec 20
  there"), each day's
  card tagged for rain, snow, storms, ice (freezing rain or drizzle), hail and strong wind (gusts
  or the wind itself over 50 km/h), the first three by its five times, ice, hail and wind by any
  of its 24 hours, as in the Single city view. The day is
  in the address (`?date=2026-12-20`) so it can be shared; a date further out than the chosen number of days raises it to reach the date. Each place can
  be set to a day of the trip ("Choose days", then "Visit on" per row), counted from the
  stepper's day, so stepping moves the whole trip; a place whose day lies past its forecast
  says "No forecast yet" and keeps its day. "Same day for all" clears the days. A city's name
  opens its forecast in a dialog, the Single city view (full screen on a phone), its days
  reaching the one compared; its day's card opens that day hour by hour there. Back closes the
  dialog rather than leaving the page. Compact view shows each city as a small card, its country
  on a line under its name, the day's low and high with tags for rain, snow, storms, ice, hail
  and strong wind, then the five times one under another (time, weather, temperature, chance of
  rain), side by side in a grid; the card still opens the day's hours. The choice is kept in
  this browser.
- **Single city** (`/city`): one city's days as cards with five periods each (06:00, 10:00,
  14:00, 18:00, 22:00), tagged as in Compare cities; a card opens the day's 24 hours with totals.
  Compare cities and Single city share their address state: the day (`date=`), the number of
  days once chosen or linked (`days=`, over this browser's choice) and the city shown alone
  (`city=`, the one picked or last added), and the link from one to the other carries them.
- **Cities**: search to add, drag (or keyboard) to reorder, reverse the order (for a return
  trip; days are mirrored so the return trip runs forward), remove. The cities are the same
  in every view (and stay in this browser). Save, on the city panel, updates the list the cities were opened from or last saved as
  ("Opened from Trip", off with "No changes" while they are as the list holds them, and asking first
  when the list was changed since, on the Saved page, in another tab or on another device), or
  saves them as a new named list; lists are opened, edited and deleted on the Saved page: signed in with Google, lists are kept in the account and shown on any browser
  signed in to it; otherwise in this browser. Signed in with lists still in this browser,
  "Move to my account" moves each one (one the account already holds is not copied again; one
  under a name the account uses gets a free name such as "Trip (2)"), and a list the account
  can't take stays in the browser with the reason (once the account holds 100 lists, the move
  stops there and the rest stay too). Signing out shows this browser's lists again, as does
  signing in to another account in another tab, with a note to reload. When the account can't be reached, the
  Saved page and Save say so and shows the lists saved in this browser for that account meanwhile, and a new
  list saved then is kept in this browser for now (the route view's save says so too), apart
  from the browser's own lists: nobody signed out, or signed in to another account, on this
  browser sees it. Meanwhile those lists can be deleted but not updated, and the account's own
  lists wait until it answers. The next time it does (when the Saved page reads the lists, or at the
  next page load while signed in, whichever view), those lists move into it without asking; the
  Saved page says how many, and names one the account already used the name of ("Trip is now in your
  account as Trip (2)"); one it refuses (full, say) stays held, with the reason and a button
  to remove it, and is tried again. A move made on page load is told the next time the Saved page
  shows. A sign-in lasts 30 days, however often the site is visited. Sign-in is offered only when the site is set up for it. A
  list keeps each place's day and, when it has days, the trip's first day
  (the day it was loaded on, or the day Compare shows whenever its days or places change
  there, moved by stepping), which loading in Compare selects again (a past one opens on
  today, one beyond the forecast on its last day); Compare opened without a date shows the
  trip's first day, and the Days setting can't be lowered below it. A newly saved or updated
  list holds at most 250 places (a route at 25 km spacing reaches that at about 6,250 km); a
  longer list saved before the limit still loads.
- **Saved** (`/lists`, the fourth view in the nav): every saved route and city list as a card,
  routes (lists saved from the route view with its settings, which open as a route) under Routes
  first and the rest under City lists, a heading left out with no cards under it; each card shows
  what it holds and its first day. A route's main button is Open route, with Open in Compare
  beside it; a city list's is Open in Compare, with Open as route beside it; Open in Compare replaces the cities being compared with the
  list's, on its first day, and Delete removes it after asking. Open as route (a list of two
  places or more) opens a list saved from the route as that route, with every setting it kept
  (its departure moved into the forecast: past its end, to the last day it reaches at that time
  of day; once it has gone, before the next full hour, to the next time that time of day comes,
  tomorrow for a time earlier today) and its ticked weather ticked (a list saved with none
  leaves the ticks alone; one updated with none unticks them); once its places or days were edited, it
  opens from its places as below, keeping the places to pass it still holds, the hours, leaving
  times, spacing and the departure's time of day. A list without settings (saved from Compare, or
  before routes kept them) opens the route view from its first place to its last, with no place to pass
  (a round trip, its last place its first, turns back at the place farthest from the start, and
  shows no button with no other place), each of its days but the last ending at a chosen night
  at that day's last place (the inverse of the route's Save route; one at the start or the
  destination is left out; a list's days are calendar days, so a route saved with a late
  departure reopens with its days split at midnights), leaving on
  its first day at the hour the route would leave by default when that day is ahead (moved back
  to the forecast's last day when past it), else at the route's default; it replaces the route's trip and any places picked there, and searches as a
  shared link does. Edit opens the list's editor
  (`/lists?edit=<id>`): its name, first day (or none) and places (each place's day, from the
  forecast's 16 days on to one past the list's last, dated from the first day when there is
  one; drag or keyboard to reorder, remove, reverse, Same day for all, search to add, up to 250),
  saved only on Save changes, which a list with no place can't use; Cancel asks
  before dropping changes. Leaving the editor any other way keeps the changes in this tab, the
  list's card saying "Unsaved changes" until they are saved or cancelled; a list changed
  elsewhere meanwhile is taken over when nothing was edited, else Save says it replaces that
  change. Lists held for an account out of reach can't be edited. Signed in, Move to my account and
  the notes on lists held or moved for the account are here too. The page reads the lists again
  each time it shows, so a list saved elsewhere appears on coming back.
- **Days**: 1 to 16 (Open-Meteo's limit), 10 by default; the choice is kept in this browser (a
  date further out raising it does so for that visit only).
- Works on phones (the city panel slides in from the side), in light and dark themes.
