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
  a day at a time. The day is in the address (`?date=2026-12-20`) so it can be shared.
- **Single city** (`/city`): one city's days as cards with five periods each (06:00, 10:00,
  14:00, 18:00, 22:00); a card opens the day's 24 hours with totals.
- **Cities**: search to add, drag (or keyboard) to reorder, reverse the order (for a return
  trip), remove. Named city lists can be saved, loaded, updated and deleted; they stay in
  this browser.
- **Route forecast** (`/route`): the weather along a drive. Choose a start, a destination and
  optionally a place to pass, the departure (the next full hour by default; optional: without
  one the route is its list of towns, with no times or weather) and how far apart
  the towns are (25 to 200 km, 50 by default), then find routes. Up to three alternative routes
  (one when passing a via place) show as cards (distance, driving time, the roads that set each
  apart, the countries crossed);
  for the chosen one, a town about every N km is listed (within 15% of it, a bigger town a
  little further preferred over a small one on the mark, a km mark where none is near; never
  closer than a third of N to the via place or the end) with the time the car gets
  there and the forecast then (condition, temperature, rain in mm and its chance, wind).
  Arrivals past the 16-day forecast say there is no forecast yet. The whole trip is in the
  address, so it can be bookmarked and shared; a shared link finds its routes by itself. The
  trip is kept between views and visits, like the cities (a departure already past moves to
  the next full hour); New trip starts over.
- **Days**: 1 to 16 (Open-Meteo's limit), 10 by default.
- Works on phones (the city panel slides in from the side), in light and dark themes.
