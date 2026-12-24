import { usePathname, useRouter } from "next/navigation";
import {
  type ChangeEvent,
  startTransition,
  use,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { browser } from "react-dom";
import { useTownOpener } from "@/forecast/use-town-dialog";
import { ferrySpans } from "@/routing/geometry";
import { hourStart } from "@/shared/clock";
import { type PickerOpener, pickerOpener } from "@/shared/open-picker";
import { sliderValue } from "@/shared/slider-value";
import { useClock } from "@/shared/use-clock";
import { useLoaded } from "@/shared/use-loaded";
import { isChosenNight } from "@/trip/day-ends";
import { dayStrips, missingStrips, type StripText } from "@/trip/day-strip.helpers";
import { type GraphText, routeGraph, routeGraphNow } from "@/trip/route-graph.helpers";
import { routeListDraft } from "@/trip/route-list.helpers";
import { type MapText, routeMapView } from "@/trip/route-map.helpers";
import {
  chosenOnSamePass,
  nightsOnRoute,
  sleepElsewhereKind,
  sleepElsewhereTrip,
} from "@/trip/sleep-elsewhere.helpers";
import { hoursByStop, stopsWithin, tripSpan } from "@/trip/stops";
import { dayTimeline, stopTimes } from "@/trip/timeline";
import { chosenDayRows, setAsideNotes, tripDays } from "@/trip/trip-days.helpers";
import { placesQuery } from "@/trip/trip-storage";
import { foldedSummary, type SummaryText, tripSummary } from "@/trip/trip-summary.helpers";
import {
  DRIVE_HOURS,
  departureInstant,
  departureInWindow,
  departureWindow,
  holdsTrip,
  nextFullHour,
  type TripNight,
  type TripSettings,
  tripQuery,
  wallTime,
} from "@/trip/trip-url";
import {
  canHighlight,
  type DepartureField,
  dayOneDeparture,
  departureHint,
  departureOnAddress,
  departureOnLeave,
  departureReasonDropped,
  departureToKeep,
  departureTyped,
  departureWindowText,
  driveNote,
  highlightOptions,
  leaveAtWith,
  nightsOnFind,
  nightsWith,
  nightsWithout,
  placesOf,
  routeCards,
  routeOnFind,
  samePlaces,
  searchedNight,
  stopName,
  stopNight,
  stopRowId,
  stopRows,
  TOWNS_CREDITS,
  townOpening,
  UNTOUCHED,
} from "@/trip/trip-workspace.helpers";
import { useFocusHandoff } from "@/trip/use-focus-handoff";
import { useKeptTrip } from "@/trip/use-kept-trip";
import { useNightFocus } from "@/trip/use-night-focus";
import { useRouteStops } from "@/trip/use-route-stops";
import { useSettingsFold } from "@/trip/use-settings-fold";
import type { SleepElsewhereActions } from "@/trip/use-sleep-elsewhere";
import { useTripPlaces } from "@/trip/use-trip-places";
import { loadRouteForecast } from "@/weather/forecast-store";
import { highlightsStore } from "@/weather/highlights-store";
import { forecastDays, routeForecastKey } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

/** The departure field: what it shows, the times it takes, why what was left in it was put back
 * (null once a time is taken), and its handlers. */
export interface DepartureFieldView {
  value: string;
  min: string;
  max: string;
  hint: string | null;
  change: (event: ChangeEvent<HTMLInputElement>) => void;
  leave: () => void;
  picker: PickerOpener;
}

export function useTripWorkspace(t: GraphText & SummaryText & StripText & MapText) {
  // The departure defaults to the next hour where the viewer is, so only the browser can render.
  use(browser("The departure time defaults to the next hour in the viewer's time zone."));
  const router = useRouter();
  const pathname = usePathname();
  // Moves on each hour, so the default departure on a page left open isn't in the past.
  const now = useClock("hour");
  // The address's trip, or the kept one while the view brings it back; parsed once per address, so
  // the places keep their identity for the memos below.
  const { settings, waiting, forget, clash } = useKeptTrip();
  const depart = settings.depart ?? nextFullHour(now);
  // Built from the hourly clock, so it moves on with the default departure.
  const departWindow = useMemo(() => departureWindow(now), [now]);
  // Places being chosen; routes are found only for the ones in the address, which "Find routes"
  // or a shared link sets.
  const addressPlaces = placesOf(settings);
  const places = useTripPlaces(waiting ?? settings, t);
  const { draft } = places;
  const changed = !samePlaces(draft, addressPlaces);

  // The slider shows the value being dragged; the address, and so the towns, change on release.
  const [spacing, setSpacing] = useState(settings.spacing);
  const [followedSpacing, setFollowedSpacing] = useState(settings.spacing);
  if (followedSpacing !== settings.spacing) {
    setFollowedSpacing(settings.spacing);
    setSpacing(settings.spacing);
  }

  // The checkbox shows the latest click until the address has it; the weather follows the address.
  const [shownTimed, showTimed] = useOptimistic(settings.timed);
  const { timed } = settings;
  // The daily hours likewise show the latest edit until the address has it.
  const [shownDrive, showDrive] = useOptimistic(settings.drive);
  // The nights too, the stops ending their days at them at once, so a second click builds on the
  // first.
  const [nights, showNights] = useOptimistic(settings.nights);
  // And each day's leaving time.
  const [leaveAt, showLeave] = useOptimistic(settings.leaveAt);

  // The departure field shows the address's, or what is typed until the address has it.
  const [departField, setDepartField] = useState<DepartureField>(UNTOUCHED);
  const [followedDepart, setFollowedDepart] = useState(depart);
  if (followedDepart !== depart) {
    setFollowedDepart(depart);
    setDepartField(departureOnAddress(departField, depart));
  }
  // What every change is written onto, so none puts back a value still on its way.
  const current = {
    ...settings,
    spacing,
    timed: shownTimed,
    drive: shownDrive,
    nights,
    leaveAt,
    depart: departureToKeep(departField, settings.depart, departWindow),
  };

  /** Writes `next` to the address, in place, or as a new page (`push`) where Back should bring
   * the trip before it back. */
  const go = (next: TripSettings, how: "replace" | "push" = "replace") => {
    const query = tripQuery(next);
    router[how](query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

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
  const arrivals = times?.arrivals ?? stops?.map(() => thisHour) ?? [];
  // Times are the viewer's clock, wherever the stops are.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const days = stops
    ? forecastDays(
        times ? tripSpan(departure, arrivals) : { from: thisHour, to: thisHour },
        now.getTime(),
      )
    : null;
  // Stops reached before or beyond the forecast's days say so without being asked about.
  const asked = stops && days ? stopsWithin(stops, arrivals, days) : [];
  const forecastKey = days ? routeForecastKey(asked, days) : null;
  const forecast = useLoaded<TimedWeather[][], "unavailable">(forecastKey, async (signal) => {
    const result = days ? await loadRouteForecast(asked, days, { signal }) : null;
    return result?.ok ? result : { ok: false, error: "unavailable" };
  });
  // Each stop's hours once the forecast is in, for the rows and the graph alike.
  const weather =
    forecast.status === "done" && days
      ? { days, hours: hoursByStop(arrivals, days, forecast.value) }
      : null;
  // Leaving at a time the advice offers sets the departure, ticking it on if it was off.
  const leave = (at: number) => {
    setDepartField(UNTOUCHED);
    startTransition(() => {
      showTimed(true);
      go({ ...current, timed: true, depart: wallTime(new Date(at)) });
    });
  };
  const nightNames = placed
    ? placed.nights.flatMap((index) => {
        const stop = placed.stops[index];
        return stop ? [stopName(stop, t)] : [];
      })
    : [];
  const canAddNight = nights.length < DRIVE_HOURS.days;
  // The weather to point out along the way, this browser's own choice across trips.
  const ticked = useSyncExternalStore(
    highlightsStore.subscribe,
    highlightsStore.getSnapshot,
    highlightsStore.getServerSnapshot,
  );
  const rows = stops ? stopRows(stops, times, weather, t, timeZone, ticked) : [];
  // The days of driving the stops are listed in.
  const drivingDays = stops
    ? tripDays(
        stops,
        timeline,
        times,
        rows,
        shownDrive,
        { nights: placed?.nights ?? [], canChoose: canAddNight },
        t,
        timeZone,
        leaveAt,
        road ?? [],
      )
    : [];
  const changeDrive = (drive: number[]) =>
    startTransition(() => {
      showDrive(drive);
      go({ ...current, drive });
    });
  // Day 1's time moves the departure within its date, as the departure field would take it.
  const changeLeave = (day: number, time: string | null): string | null => {
    if (day === 1) {
      if (time === null) return null;
      const next = dayOneDeparture(time, current.depart, depart);
      if (next === null) return null;
      if (!departureInWindow(next, departWindow)) {
        return t("trip.departureOutside", departureWindowText(departWindow));
      }
      // Written as the field writes a time, so a change made before the address has it (a later
      // day's time) keeps this departure rather than the address's.
      setDepartField(departureTyped(UNTOUCHED, next, departWindow));
      go({ ...current, depart: next });
      return null;
    }
    const stored = current.timed ? current.depart : null;
    const next = leaveAtWith(leaveAt, day, time, stored, drivingDays.length);
    if (JSON.stringify(next) === JSON.stringify(leaveAt)) return null;
    startTransition(() => {
      showLeave(next);
      go({ ...current, leaveAt: next });
    });
    return null;
  };
  const changeNights = (next: TripNight[]) =>
    startTransition(() => {
      showNights(next);
      go({ ...current, nights: next });
    });
  // A stop's button chooses its night, or drops the nights ending the day there.
  const toggleNight = (index: number) => {
    const stop = stops?.[index];
    if (!placed || !stop) return;
    changeNights(
      placed.nights.includes(index)
        ? nightsWithout(nights, placed.ends, index)
        : nightsWith(placed.ends, placed.setAside, stopNight(stop, viaPlaces), index),
    );
  };
  const sleepElsewhereActions: SleepElsewhereActions | null =
    route && placed
      ? {
          kind: (place) => sleepElsewhereKind(route, viaPlaces, place, current.vias.length),
          dropsDraft: changed,
          confirm: (index, place) => {
            const next = sleepElsewhereTrip(current, route, viaPlaces, place, placed.ends, index);
            if (!next) return;
            nightFocus.focusChosen(place, true);
            // A new page, so Back brings the trip before it back if the new search fails.
            startTransition(() => {
              showNights(next.nights);
              go(next, "push");
            });
          },
          chooseOnRoute: (index, place) => {
            const chosenElsewhere = chosenOnSamePass(placed, route, viaPlaces, place, index);
            nightFocus.focusChosen(place, false);
            changeNights(
              nightsOnRoute(nights, route, viaPlaces, place, placed.ends, index, chosenElsewhere),
            );
          },
        }
      : null;
  // The stop list's controls that drop a night go with it, so focus moves on once it lands.
  const routesRef = useRef<HTMLElement>(null);
  const nightFocus = useNightFocus(nights, placed, route, {
    failed: routes.status === "failed",
    section: routesRef,
  });
  const town = useTownOpener();
  // The stop list's buttons and the map's pins open the same forecast.
  const openTown = (index: number, opener: HTMLElement) => {
    const stop = stops?.[index];
    if (stop) town.show(townOpening(stop, index, times, t, opener));
  };
  const toggleListedNight = (index: number) => {
    const stop = stops?.[index];
    if (stop && placed?.nights.includes(index)) nightFocus.focusAfter(stopRowId(stop));
    toggleNight(index);
  };
  const removeSetAsideNight = (night: TripNight) => {
    nightFocus.focusAfter(null);
    changeNights(nights.filter((other) => other !== night));
  };
  // Each day's strip, in the same order as the days; a trip without a departure has none, as its
  // rows show no weather.
  const strips =
    stops && times && weather ? dayStrips(stops, timeline, times, weather, t, ticked) : null;
  // A day the forecast doesn't reach keeps a strip's place, saying so, in line with its neighbours.
  const stripsMissing =
    strips && times && weather ? missingStrips(strips, timeline, times, weather.days, t) : null;
  const stripLoading = timed && forecast.status === "loading";
  // Each day ending at a chosen night drops it from its foot.
  const listedDays = drivingDays.map((day, index) => {
    const end = day.removeNight;
    return {
      ...day,
      removeNight: end && { ...end, remove: () => toggleListedNight(end.index) },
      strip: strips?.[index] ?? null,
      stripMissing: stripsMissing?.[index] ?? null,
      stripLoading,
    };
  });
  // The settings' rows of days ending at a chosen night say so.
  const chosenDays = chosenDayRows(drivingDays, t).map((row) =>
    row ? { ...row, remove: () => toggleNight(row.index) } : null,
  );
  const ready = Boolean(draft.from && draft.to);
  const routesFound = found.length > 0;
  const fold = useSettingsFold({
    found: routesFound,
    places: placesQuery(addressPlaces),
    changed,
  });
  // A departure put back says why until the settings fold or open again (a search, Edit), as the
  // departure itself may not change and so wouldn't clear it.
  const [followedOpen, setFollowedOpen] = useState(fold.open);
  if (followedOpen !== fold.open) {
    setFollowedOpen(fold.open);
    setDepartField(departureReasonDropped);
  }
  // The summary and the tools beside the routes go when the routes do (searching again), the
  // form opening in the summary's place: focus goes to the routes, or the Start field.
  const routesGoneRef = useFocusHandoff(() => routesRef.current ?? fold.start());
  // The clash notice goes once a choice is made, from one of its buttons: focus goes to the
  // Start field, or to Edit while the settings are folded (the field is hidden then).
  const clashGoneRef = useFocusHandoff(() => (fold.open ? fold.start() : fold.toggleRef.current));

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
        setDepartField(UNTOUCHED);
        // The router's own transition joins this one, so the click shows until the address lands.
        startTransition(() => {
          showTimed(checked);
          go({ ...current, timed: checked, depart: null });
        });
      },
      depart: {
        value: departField.draft ?? depart,
        min: departWindow.min,
        max: departWindow.max,
        hint: departureHint(departField, departWindow, t),
        change: (event: ChangeEvent<HTMLInputElement>) => {
          const typed = event.target.value;
          setDepartField((field) => departureTyped(field, typed, departWindow));
          if (departureInWindow(typed, departWindow)) go({ ...current, depart: typed });
        },
        leave: () => setDepartField((field) => departureOnLeave(field, departWindow)),
        picker: pickerOpener,
      } satisfies DepartureFieldView,
      drive: {
        drive: shownDrive,
        daysNeeded: (timeline.at(-1)?.day ?? 0) + 1,
        change: changeDrive,
        chosenDays,
      },
      spacing,
      spacingText: t("trip.spacingValue", { km: spacing }),
      changeSpacing: (value: number | readonly number[]) =>
        setSpacing(sliderValue(value, settings.spacing)),
      commitSpacing: (value: number | readonly number[]) =>
        go({ ...current, spacing: sliderValue(value, settings.spacing) }),
      canFind: ready,
      canStartOver: holdsTrip(settings) || holdsTrip(draft) || waiting !== null,
      startOver: () => {
        forget();
        places.clear();
        setDepartField(UNTOUCHED);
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
      graph:
        stops && weather
          ? times
            ? routeGraph(stops, timeline, times, weather, t, timeZone)
            : routeGraphNow(stops, thisHour, weather, t, timeZone)
          : null,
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
      // The routes or stops being found count as the forecast on its way: it can't be asked for
      // before.
      forecast: {
        loading:
          routes.status === "loading" ||
          towns.status === "loading" ||
          forecast.status === "loading",
        failed: forecast.status === "failed",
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
      list: stops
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
        : null,
    },
    // Outside the stop list, so an opening outlives the route going (the address changed under
    // it) and never comes back open with the route.
    town: { town: town.town, open: town.open, onClose: town.close, onClosed: town.closed },
    stops: {
      shown: route !== null,
      loading: towns.status === "loading",
      failed: towns.status === "failed",
      retryable: towns.status === "failed" && towns.error === "unavailable",
      retry: towns.retry,
      summary: stops ? t("trip.stopsSummary", { count: stops.length, km: settings.spacing }) : "",
      days: listedDays,
      oneDay: drivingDays.length <= 1,
      timed,
      // Only a timed trip's rows show weather to colour.
      highlights:
        timed && stops && canHighlight(forecast.status, rows)
          ? { options: highlightOptions(ticked, t), toggle: highlightsStore.toggle }
          : null,
      drive: shownDrive,
      changeDrive,
      changeLeave,
      timesIn: t("trip.timesIn", { zone: timeZone }),
      drivingNote:
        driveNote(settings.drive, nightNames, departure, t, timeZone, leaveAt) ?? t("trip.nonStop"),
      setAside: placed ? setAsideNotes(placed.setAside, t) : [],
      toggleNight: toggleListedNight,
      removeNight: removeSetAsideNight,
      moonRef: nightFocus.moonRef,
      searchRef: nightFocus.searchRef,
      canAddNight,
      addNight: (city: City) => {
        if (placed && isChosenNight(placed, city)) return;
        changeNights([...nights, searchedNight(route, viaPlaces, city)]);
      },
      sleepElsewhere: sleepElsewhereActions,
      credit: towns.status === "done" ? TOWNS_CREDITS[towns.value.source] : null,
      forecastLoading: forecast.status === "loading",
      forecastFailed: forecast.status === "failed",
      retryForecast: forecast.retry,
      heightsLoading: heights.status === "loading",
      heightsFailed: heights.status === "failed",
      retryHeights: heights.retry,
      openTown,
    },
  };
}
