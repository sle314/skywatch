import { startTransition, use, useEffect, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import { useTownOpener } from "@/forecast/use-town-dialog";
import { ferrySpans } from "@/routing/geometry";
import { hourStart } from "@/shared/clock";
import { sliderValue } from "@/shared/slider-value";
import { useClock } from "@/shared/use-clock";
import { useStore } from "@/shared/use-store";
import type { StripText } from "@/trip/days/day-strip.helpers";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";
import { chosenDayRows, setAsideNotes } from "@/trip/days/trip-days.helpers";
import {
  dayOneDeparture,
  departureOnDate,
  departureWindowText,
  leaveAtWith,
} from "@/trip/departure/departure-field.helpers";
import { useDepartureField } from "@/trip/departure/use-departure-field";
import { FULL_FRAME, type GraphFrame } from "@/trip/graph/graph-layout.helpers";
import { type GraphText, routeGraph, routeGraphNow } from "@/trip/graph/route-graph.helpers";
import { type MapText, routeMapView } from "@/trip/map/route-map.helpers";
import { nightsOnFind } from "@/trip/nights/trip-nights.helpers";
import { useTripNights } from "@/trip/nights/use-trip-nights";
import { placesOf, samePlaces } from "@/trip/places/trip-places.helpers";
import { useTripPlaces } from "@/trip/places/use-trip-places";
import { preferencesSync } from "@/trip/preferences-sync";
import { type StatusText, statusNotes } from "@/trip/route-status.helpers";
import { routeListDraft } from "@/trip/save-list/route-list.helpers";
import { canHighlight, highlightOptions } from "@/trip/stops/highlight-view.helpers";
import { rowFieldOptions } from "@/trip/stops/row-fields";
import { rowFieldsStore } from "@/trip/stops/row-fields-store";
import { stopDaysView } from "@/trip/stops/stop-list.helpers";
import { filledZones, stopName, townOpening } from "@/trip/stops/stop-rows.helpers";
import { useRouteForecast } from "@/trip/stops/use-route-forecast";
import { useRouteStops } from "@/trip/stops/use-route-stops";
import { placesQuery } from "@/trip/trip-storage";
import { foldedSummary, type SummaryText, tripSummary } from "@/trip/trip-summary.helpers";
import { TOWNS_CREDITS } from "@/trip/trip-text";
import {
  DRIVE_HOURS,
  departureInstant,
  departureInWindow,
  holdsTrip,
  nextFullHour,
  wallTime,
} from "@/trip/trip-url";
import { driveNote, routeCards, routeOnFind } from "@/trip/trip-workspace.helpers";
import { useFocusHandoff } from "@/trip/use-focus-handoff";
import { useKeptTrip } from "@/trip/use-kept-trip";
import { useRouteCompare } from "@/trip/use-route-compare";
import { useSettingsFold } from "@/trip/use-settings-fold";
import { useTripAddress } from "@/trip/use-trip-address";
import { highlightsStore } from "@/weather/highlights-store";

export function useTripWorkspace(t: GraphText & SummaryText & StripText & MapText & StatusText) {
  // The departure defaults to the next hour where the viewer is, so only the browser can render.
  use(browser("The departure time defaults to the next hour in the viewer's time zone."));
  // Moves on each hour, so the default departure on a page left open isn't in the past.
  const now = useClock("hour");
  // The address's trip, or the kept one while the view brings it back; parsed once per address, so
  // the places keep their identity for the memos below.
  const { settings, waiting, forget, clash } = useKeptTrip();
  const depart = settings.depart ?? nextFullHour(now);
  // Places being chosen; routes are found only for the ones in the address, which "Find routes"
  // or a shared link sets.
  const addressPlaces = placesOf(settings);
  const places = useTripPlaces(waiting ?? settings, t);
  const { draft } = places;
  const changed = !samePlaces(draft, addressPlaces);

  const address = useTripAddress(settings);
  const { go } = address;
  const { spacing, timed: shownTimed, drive: shownDrive, nights, leaveAt } = address.shown;
  const { timed } = settings;

  // The hours as shown, so a day's hours edit moves the stops at once, as a night does.
  const { routes, found, selected, route, towns, heights, road, viaPlaces, placed } = useRouteStops(
    settings,
    shownDrive,
    nights,
  );
  const stops = placed?.stops ?? null;
  const departure = departureInstant(depart) ?? now.getTime();
  const timeline = useMemo(
    () =>
      placed && route
        ? dayTimeline(placed.stops, placed.overnights, ferrySpans(route.points, route.ferries))
        : [],
    [placed, route],
  );
  // Without a departure there are no arrival hours: the graph shows every stop's weather now.
  const times = useMemo(
    () => (timed ? stopTimes(timeline, departure, leaveAt) : null),
    [timed, timeline, departure, leaveAt],
  );
  const thisHour = hourStart(now);
  // The viewer's clock: the times set are read on it, and it stands in for a stop's own zone
  // until the forecast tells that.
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const { forecast, weather } = useRouteForecast(stops, times, departure, now);
  const stopZones = useMemo(
    () => (stops ? filledZones(stops, weather?.zones).map((zone) => zone ?? undefined) : []),
    [stops, weather?.zones],
  );
  const nightNames = useMemo(
    () =>
      placed
        ? placed.nights.flatMap((index) => {
            const stop = placed.stops[index];
            return stop ? [stopName(stop, t)] : [];
          })
        : [],
    [placed, t],
  );
  const canAddNight = nights.length < DRIVE_HOURS.days;
  // The weather to point out along the way, kept in the browser and, signed in, the account.
  const ticked = useStore(highlightsStore);
  // One function per change of what it draws, so the graph's own memo holds between renders.
  const drawGraph = useMemo(
    () =>
      stops && weather
        ? (frame: GraphFrame) =>
            times
              ? routeGraph(
                  stops,
                  timeline,
                  times,
                  weather,
                  t,
                  // Its days by the start's clock, each stop's time by its own.
                  stopZones[0] ?? timeZone,
                  road ?? [],
                  stopZones,
                  frame,
                  ticked,
                )
              : routeGraphNow(stops, thisHour, weather, t, timeZone, road ?? [], frame)
        : null,
    [stops, weather, times, timeline, t, stopZones, timeZone, road, thisHour, ticked],
  );
  const graphDrawn = useMemo(() => drawGraph?.(FULL_FRAME) != null, [drawGraph]);
  // Which parts of a stop's row its line shows, kept in the browser and, signed in, the account.
  const rowChoice = useStore(rowFieldsStore);
  useEffect(() => preferencesSync.start(), []);
  const rowFields = useMemo(
    () => ({
      options: rowFieldOptions(rowChoice, timed, t),
      untimed: !timed,
      toggle: rowFieldsStore.toggle,
    }),
    [rowChoice, timed, t],
  );
  const { rows, days } = useMemo(
    () =>
      stopDaysView(
        {
          stops,
          timeline,
          times,
          weather,
          drive: shownDrive,
          nightStops: placed?.nights ?? [],
          canAddNight,
          leaveAt,
          ticked,
          rowChoice,
          timeZone,
        },
        t,
      ),
    [
      stops,
      timeline,
      times,
      weather,
      shownDrive,
      placed,
      canAddNight,
      leaveAt,
      ticked,
      rowChoice,
      timeZone,
      t,
    ],
  );
  const routesRef = useRef<HTMLElement>(null);
  // Only a timed trip's rows show weather to colour. While the towns reload the checkboxes stay
  // as they were, shown or not, so the tabs under them hold still; on a route's first load, with
  // nothing to go by yet, they show.
  const settledHighlights =
    towns.status === "loading" ? null : Boolean(stops && canHighlight(forecast.status, rows));
  const [heldHighlights, setHeldHighlights] = useState<boolean | null>(null);
  const nextHeld = route === null ? null : (settledHighlights ?? heldHighlights);
  if (nextHeld !== heldHighlights) setHeldHighlights(nextHeld);
  const showsHighlights = Boolean(timed) && (settledHighlights ?? heldHighlights ?? true);
  const town = useTownOpener();
  const townAt = (index: number) => {
    const stop = stops?.[index];
    return stop ? townOpening(stop, index, times, t, null) : null;
  };
  // The stop list's buttons and the map's pins open the same forecast.
  const openTown = (index: number, opener: HTMLElement, date?: string) => {
    const opening = townAt(index);
    if (!opening) return;
    town.show(date ? { ...opening, opener, date, reach: date } : { ...opening, opener });
  };
  const ready = Boolean(draft.from && draft.to);
  const routesFound = found.length > 0;
  const fold = useSettingsFold({
    found: routesFound,
    places: placesQuery(addressPlaces),
    changed,
  });
  const departField = useDepartureField(depart, settings.depart, now, fold.open);
  // What every change is written onto, so none puts back a value still on its way.
  const current = {
    ...settings,
    spacing,
    timed: shownTimed,
    drive: shownDrive,
    nights,
    leaveAt,
    depart: departField.toKeep,
  };
  const tripNights = useTripNights({
    current,
    go,
    showNights: address.show.nights,
    placed,
    route,
    viaPlaces,
    changed,
    routesFailed: routes.status === "failed",
    routesRef,
  });
  // Each day ending at a chosen night drops it from its foot.
  const listedDays = days.map((day) => {
    const end = day.removeNight;
    return {
      ...day,
      stripLoading: timed && forecast.status === "loading",
      removeNight: end && { ...end, remove: () => tripNights.toggleListedNight(end.index) },
    };
  });
  // The settings' rows of days ending at a chosen night say so.
  const chosenDays = chosenDayRows(days, t).map((row) =>
    row ? { ...row, remove: () => tripNights.toggleNight(row.index) } : null,
  );
  // Leaving at a time the advice offers sets the departure, ticking it on if it was off.
  const leave = (at: number) => {
    departField.reset();
    startTransition(() => {
      address.show.timed(true);
      go({ ...current, timed: true, depart: wallTime(new Date(at)) });
    });
  };
  const changeDrive = (drive: number[]) =>
    startTransition(() => {
      address.show.drive(drive);
      go({ ...current, drive });
    });
  // Taken as the departure field would take it: kept as typed until the address has it.
  const moveDeparture = (next: string | null): string | null => {
    if (next === null) return null;
    if (!departureInWindow(next, departField.window)) {
      return t("trip.departureOutside", departureWindowText(departField.window));
    }
    departField.typed(next);
    go({ ...current, depart: next });
    return null;
  };
  // The date above the days moves the departure to another day at the same time.
  const changeDepartDate = (date: string) =>
    moveDeparture(departureOnDate(date, current.depart, depart));
  // Day 1's time moves the departure within its date.
  const changeLeave = (day: number, time: string | null): string | null => {
    if (day === 1)
      return time === null ? null : moveDeparture(dayOneDeparture(time, current.depart, depart));
    const stored = current.timed ? current.depart : null;
    const next = leaveAtWith(leaveAt, day, time, stored, days.length);
    if (JSON.stringify(next) === JSON.stringify(leaveAt)) return null;
    startTransition(() => {
      address.show.leaveAt(next);
      go({ ...current, leaveAt: next });
    });
    return null;
  };
  // The summary and the tools beside the routes go when the routes do (searching again), the
  // form opening in the summary's place: focus goes to the routes, or the Start field.
  const routesGoneRef = useFocusHandoff(() => routesRef.current ?? fold.start());
  // The clash notice goes once a choice is made, from one of its buttons: focus goes to the
  // Start field, or to Edit while the settings are folded (the field is hidden then).
  const clashGoneRef = useFocusHandoff(() => (fold.open ? fold.start() : fold.toggleRef.current));

  const listDraft = stops
    ? routeListDraft(
        stops,
        { ...addressPlaces, nights },
        timeline,
        timed ? departure : null,
        timeZone,
        leaveAt,
        {
          // The values the list's towns and days come from: the address's spacing and
          // departure, the hours, nights and leaving times as shown, the route found.
          shown: {
            ...settings,
            ...addressPlaces,
            drive: shownDrive,
            nights,
            leaveAt,
            route: selected,
          },
          ticked,
        },
      )
    : null;
  const compare = useRouteCompare(listDraft, now);

  return {
    heading: { title: t("trip.title"), subtitle: t("trip.subtitle") },
    clash: clash && { ...clash, noticeRef: clashGoneRef },
    settings: {
      // Told from the address, the trip searched, whatever is being edited; the nights counted
      // from the address until the stops are placed, so it doesn't read "Non-stop" meanwhile.
      summary: routesFound
        ? foldedSummary(
            tripSummary(
              settings,
              departure,
              placed?.nights.length ?? settings.nights.length,
              t,
              timeZone,
            ),
            changed,
            t,
          )
        : null,
      summaryRef: routesGoneRef,
      open: fold.open,
      toggle: fold.toggle,
      toggleRef: fold.toggleRef,
      formRef: fold.formRef,
      onFormFocus: fold.onFormFocus,
      startRef: fold.startRef,
      startClearRef: fold.startClearRef,
      from: places.field("from"),
      vias: places.vias,
      to: places.field("to"),
      swap: places.swap,
      timed: shownTimed,
      changeTimed: (checked: boolean) => {
        // Ticking again starts from the next hour, not a time typed before unticking.
        departField.reset();
        // The router's own transition joins this one, so the click shows until the address lands.
        startTransition(() => {
          address.show.timed(checked);
          go({ ...current, timed: checked, depart: null });
        });
      },
      depart: departField.fieldView(go, current, t),
      drive: {
        drive: shownDrive,
        daysNeeded: (timeline.at(-1)?.day ?? 0) + 1,
        change: changeDrive,
        chosenDays,
      },
      spacing,
      spacingText: t("trip.spacingValue", { km: spacing }),
      changeSpacing: (value: number | readonly number[]) =>
        address.setSpacing(sliderValue(value, settings.spacing)),
      commitSpacing: (value: number | readonly number[]) =>
        go({ ...current, spacing: sliderValue(value, settings.spacing) }),
      canFind: ready,
      // Picking places never searches by itself (each search costs), so say Find is waited for.
      unsearched: routesFound && ready && changed,
      canStartOver: holdsTrip(settings) || holdsTrip(draft) || waiting !== null,
      startOver: () => {
        forget();
        places.clear();
        departField.reset();
        fold.onStartOver();
      },
      // Finding the same places again only retries a failed search.
      find: () => {
        if (!ready) return;
        // Pins the departure shown, so the trip doesn't leave later as the hour moves on; an
        // untimed trip stays untimed, as `current` carries `timed`. A kept trip's places waiting
        // for this keep its departure as it was, "the next full hour" included.
        const pinned = waiting ? current.depart : (current.depart ?? depart);
        const route = routeOnFind(draft, waiting);
        const nights = nightsOnFind(draft, waiting, current);
        fold.onFind(changed);
        if (changed) go({ ...current, ...draft, depart: pinned, route, nights });
        else if (routes.status === "failed") routes.retry();
      },
    },
    tools: {
      routesRef,
      actionsRef: routesGoneRef,
      routes: {
        idleNote:
          routes.status === "idle" ? t(ready ? "trip.notSearched" : "trip.needPlaces") : null,
        loading: routes.status === "loading",
        error: routes.status === "failed" ? t(`trip.${routes.error}`) : null,
        // Only a planner that didn't answer may answer on a second try.
        retryable: routes.status === "failed" && routes.error === "unavailable",
        retry: routes.retry,
        found: routesFound,
        cards: routeCards(found, selected, t),
        select: (index: number) => go({ ...current, route: index }),
      },
      advice: stops
        ? {
            stops,
            timeline,
            leaveAt,
            departure: timed ? departure : null,
            now: now.getTime(),
            timeZone,
            leave,
          }
        : null,
      list: listDraft,
    },
    views: {
      shown: route !== null,
      highlights: showsHighlights
        ? { options: highlightOptions(ticked, t), toggle: highlightsStore.toggle }
        : null,
      status: statusNotes(
        {
          towns: {
            loading: towns.status === "loading",
            failed: towns.status === "failed",
            // Only a finder that didn't answer may answer on a second try.
            retry: towns.status === "failed" && towns.error === "unavailable" ? towns.retry : null,
          },
          forecast: {
            loading: forecast.status === "loading",
            failed: forecast.status === "failed",
            retry: forecast.retry,
          },
          heights: {
            loading: heights.status === "loading",
            failed: heights.status === "failed",
            retry: heights.retry,
          },
        },
        t,
      ),
      // Nothing drawn, nothing on its way and the forecast not failed: it holds none of the trip's
      // days. The stops being found count as the forecast on its way.
      graphNoForecast:
        !graphDrawn &&
        towns.status !== "loading" &&
        forecast.status !== "loading" &&
        forecast.status !== "failed",
      graph: drawGraph,
      // The answer's own array, so the map refits only on a new search.
      map: routeMapView(
        {
          found: routes.status === "done" ? routes.value : null,
          selected,
          stops,
          rows,
          overnights: placed?.overnights ?? [],
          spacingKm: settings.spacing,
          forecastFailed: forecast.status === "failed",
          openTown,
        },
        t,
      ),
      compare,
      routesRef,
    },
    // Outside the stop list, so an opening outlives the route going (the address changed under
    // it) and never comes back open with the route.
    town: { town: town.town, open: town.open, onClose: town.close, onClosed: town.closed },
    stops: {
      summary: stops ? t("trip.stopsSummary", { count: stops.length, km: settings.spacing }) : "",
      days: listedDays,
      oneDay: days.length <= 1,
      timed,
      rowFields,
      drive: shownDrive,
      changeDrive,
      changeLeave,
      departDate: timed
        ? {
            value: depart.slice(0, 10),
            min: departField.window.min.slice(0, 10),
            max: departField.window.max.slice(0, 10),
            change: changeDepartDate,
          }
        : null,
      // Each stop's own clock once the forecast has told the zones; the viewer's until then.
      timesIn: weather?.zones?.some(Boolean)
        ? t("trip.timesLocal", { zone: timeZone })
        : t("trip.timesIn", { zone: timeZone }),
      drivingNote:
        driveNote(settings.drive, nightNames, departure, t, timeZone, leaveAt) ?? t("trip.nonStop"),
      setAside: placed ? setAsideNotes(placed.setAside, t) : [],
      toggleNight: tripNights.toggleListedNight,
      removeNight: tripNights.removeSetAsideNight,
      moonRef: tripNights.moonRef,
      searchRef: tripNights.searchRef,
      canAddNight,
      addNight: tripNights.addNight,
      sleepElsewhere: tripNights.sleepElsewhere,
      credit: towns.status === "done" ? TOWNS_CREDITS[towns.value.source] : null,
      townAt,
      openTown,
    },
  };
}
