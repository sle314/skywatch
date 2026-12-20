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

- **Compare cities** (the start page, `/`): every city's forecast for the same day, stepping
  a day at a time. The day is in the address (`?date=2026-12-20`) so it can be shared; a
  date further out than the chosen number of days raises it to reach the date. Each place can
  be set to a day of the trip ("Choose days", then "Visit on" per row), counted from the
  stepper's day, so stepping moves the whole trip; a place whose day lies past its forecast
  says "No forecast yet" and keeps its day. "Same day for all" clears the days.
- **Single city** (`/city`): one city's days as cards with five periods each (06:00, 10:00,
  14:00, 18:00, 22:00); a card opens the day's 24 hours with totals.
- **Cities**: search to add, drag (or keyboard) to reorder, reverse the order (for a return
  trip; days are mirrored so the return trip runs forward), remove. The cities are the same
  in every view. Named city lists can be saved, loaded, updated and deleted; they stay in
  this browser. A list keeps each place's day and, when it has days, the trip's first day
  (the day it was loaded on, or the day Compare shows whenever its days or places change
  there, moved by stepping), which loading in Compare selects again (a past one opens on
  today, one beyond the forecast on its last day); Compare opened without a date shows the
  trip's first day, and the Days setting can't be lowered below it. A newly saved or updated
  list holds at most 250 places (a route at 25 km spacing reaches that at about 6,250 km); a
  longer list saved before the limit still loads.
- **Route forecast** (`/route`): the weather along a drive. Choose a start, a destination and
  optionally a place to pass, the departure (the next full hour by default; optional: without
  one the route is its list of towns, with no times or weather) and how far apart
  the towns are (25 to 200 km, 50 by default), then find routes. Up to three alternative routes
  (one when passing a via place) show as cards (distance, driving time, the roads that set each
  apart, the countries crossed);
  for the chosen one, a town about every N km is listed (within 15% of it, a bigger town a
  little further preferred over a small one on the mark, a km mark where none is near; never
  closer than a third of N to the via place or the end) with the time the car gets
  there and the forecast then (condition, temperature, rain in mm and its chance, wind; the mm
  or the chance left out where the forecast gives none).
  Arrivals past the 16-day forecast say there is no forecast yet. The whole trip is in the
  address, so it can be bookmarked and shared; a shared link finds its routes by itself. The
  trip is kept between views and visits, like the cities (a departure already past moves to
  the next full hour); New trip starts over. Save as city list keeps the named towns (not km
  marks) as a city list, each place on the day it is reached in the viewer's calendar and the
  departure date as its first day (without a departure, on its day of driving: all on day 1
  when driven without stops); Open in Compare cities then loads it as the cities, on that
  first day, as loading it from the lists would; a place reached past day 100 goes on day 100.
  A route of more than 250 towns can't be saved (choose a wider spacing).
- **Route graph** (on `/route`, with a departure, once the forecast is in): above the stops,
  the temperature at each stop as a line over the rain as bars (snow hatched), on one time axis
  where each night is a narrow band named for its town and, driving without stops, midnight
  starts a new day. Its caption sums it up ("Wettest: 2.4 mm at Milan, Sat 15:00; 4 to 12 °C",
  ending "; forecast until Lyon" when the forecast stops short of the trip's end, and never
  saying dry while a stop's rain amount is unknown), and "Show as
  table" lists the same figures per stop.
- **When to leave** (on `/route`, once the stops are listed): "When to leave?" asks for the
  whole 16-day forecast at every stop, once, and compares departures every 2 hours from 06:00
  to 20:00 on each day whose whole trip (with its days of driving) the forecast holds, by the
  weather on the way: rain weighed by its chance (by its amount alone where the forecast gives
  no chance), snow and freezing rain counting double, storms, strong wind and fog added, each
  stop for the driving time it stands for. It names the best departure (the earlier on a tie),
  the best on each of the next two other days, and where the departure set ranks, or that it is
  about as good (close to the best and the same word on its weather), or that its trip runs
  past the forecast or reaches an hour the forecast leaves out or gives no rain amount for,
  which no departure is compared on; "Leave then" sets that departure.
  Without a departure, the same advice without a rank. Nothing is asked until pressed.
- **Driving per day** (on `/route`): without it, arrivals assume driving without stops. List
  the hours driven each day instead (0.5 to 16 h each, up to 14 days, the last repeating for
  later days, say 4 h, then 8 h a day): each day ends at the last stop reached within its hours
  and a tenth, or at a town before it within the day's last quarter of hours (at least its last
  hour) rather than a km mark (the next stop when none is that near), the night
  is spent there, and the next day leaves at the departure's time of day, or on arrival if a
  long stretch such as a ferry gets in later. Rows show the date as it changes and "Night here"
  with the next morning's departure; without a departure, "Day 2" where each day starts. The
  hours are in the address, written on leaving the daily hours or pressing Enter (a day left
  blank is dropped), and the settings say how many days the trip takes past those listed.
- **Days**: 1 to 16 (Open-Meteo's limit), 10 by default.
- Works on phones (the city panel slides in from the side), in light and dark themes.
