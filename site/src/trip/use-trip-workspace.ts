import { usePathname, useRouter } from "next/navigation";
import {
  type ChangeEvent,
  startTransition,
  use,
  useEffect,
  useMemo,
  useOptimistic,
  useState,
} from "react";
import { browser } from "react-dom";
import { loadRoutes, loadTowns } from "@/routing/route-api";
import type { Route, RoutingError, Town, TownsError, TownsSource } from "@/routing/types";
import { hourStart } from "@/shared/clock";
import { tabStorage } from "@/shared/page-storage";
import { sliderValue } from "@/shared/slider-value";
import { useClock } from "@/shared/use-clock";
import { useLoaded } from "@/shared/use-loaded";
import { type GraphText, routeGraph, routeGraphNow } from "@/trip/route-graph.helpers";
import { routeListDraft } from "@/trip/route-list.helpers";
import {
  buildStops,
  hoursByStop,
  stopsWithin,
  townRadiusKm,
  tripSamples,
  tripSpan,
  viaOnRoute,
  withNights,
} from "@/trip/stops";
import { driveDays, stopTimes } from "@/trip/timeline";
import { setAsideNotes, tripDays } from "@/trip/trip-days.helpers";
import { keptPlaces, loadPicked, placesQuery, savePicked } from "@/trip/trip-storage";
import {
  departureInstant,
  holdsTrip,
  nextFullHour,
  routePoints,
  type TripSettings,
  tripQuery,
  wallTime,
} from "@/trip/trip-url";
import {
  type DepartureField,
  departureOnAddress,
  departureOnLeave,
  departureToKeep,
  departureTyped,
  driveNote,
  nightsOnFind,
  type Places,
  placesOf,
  placeText,
  routeCards,
  routeOnFind,
  samePlaces,
  stopName,
  stopRows,
  TOWNS_CREDITS,
  UNTOUCHED,
} from "@/trip/trip-workspace.helpers";
import { useKeptTrip } from "@/trip/use-kept-trip";
import { loadRouteForecast } from "@/weather/forecast-store";
import { forecastDays, routeForecastKey } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

type PlaceKey = keyof Places;

const NO_PLACES: Places = { from: null, via: null, to: null };

export function useTripWorkspace(t: GraphText) {
  // The departure defaults to the next hour where the viewer is, so only the browser can render.
  use(browser("The departure time defaults to the next hour in the viewer's time zone."));
  const router = useRouter();
  const pathname = usePathname();
  // Moves on each hour, so the default departure on a page left open isn't in the past.
  const now = useClock("hour");
  // The address's trip, or the kept one while the view brings it back; parsed once per address, so
  // the places keep their identity for the memos below.
  const { settings, waiting, forget } = useKeptTrip();
  const depart = settings.depart ?? nextFullHour(now);
  // Places being chosen; routes are found only for the ones in the address, which "Find routes"
  // or a shared link sets.
  const addressPlaces = placesOf(settings);
  // When the places shown change (a link, a find, a kept trip's places waiting for Find routes),
  // the fields show them again; the same ones again (the view shown again) leave what was typed.
  const shownPlaces = placesOf(waiting ?? settings);
  // Places picked before Next dropped this page (it keeps only the last few shown) come back.
  const [draft, setDraft] = useState<Places>(
    () => keptPlaces(loadPicked(tabStorage()), shownPlaces) ?? shownPlaces,
  );
  const [followed, setFollowed] = useState<Places>(shownPlaces);
  if (!samePlaces(followed, shownPlaces)) {
    setFollowed(shownPlaces);
    setDraft(shownPlaces);
  }
  const shownQuery = placesQuery(shownPlaces);
  const draftQuery = placesQuery(draft);
  useEffect(() => {
    savePicked(
      tabStorage(),
      draftQuery === shownQuery ? null : { shown: shownQuery, draft: draftQuery },
    );
  }, [shownQuery, draftQuery]);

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
    depart: departureToKeep(departField, settings.depart),
  };

  const go = (next: TripSettings) => {
    const query = tripQuery(next);
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const { from, via, to } = settings;
  const points = routePoints(settings);
  const routesKey = points ? JSON.stringify(points.map((p) => [p.latitude, p.longitude])) : null;
  const routes = useLoaded<Route[], RoutingError>(routesKey, async () => {
    const result = await loadRoutes(points ?? []);
    return result.ok ? { ok: true, value: result.routes } : result;
  });
  const found = routes.status === "done" ? routes.value : [];
  const selected = Math.min(settings.route, Math.max(0, found.length - 1));
  const route = found[selected] ?? null;

  const samples = useMemo(
    () => (route ? tripSamples(route.points, settings.spacing) : []),
    [route, settings.spacing],
  );
  const radiusKm = townRadiusKm(settings.spacing);
  const townsKey = route ? `${routesKey}|${route.id}|${settings.spacing}` : null;
  const towns = useLoaded<{ candidates: Town[][]; source: TownsSource }, TownsError>(
    townsKey,
    async () => {
      const result = await loadTowns(samples.slice(1, -1), radiusKm);
      return result.ok ? { ok: true, value: result } : result;
    },
  );

  // Without town names the trip is still listed, by km along the way.
  const named = towns.status === "done" ? towns.value.candidates : null;
  const unnamed = towns.status === "failed";
  const candidates = useMemo(() => named ?? (unnamed ? [] : null), [named, unnamed]);
  const viaPlace = useMemo(() => (route && via ? viaOnRoute(route, via) : null), [route, via]);
  const listed = useMemo(() => {
    if (!route || !from || !to || !candidates) return null;
    return buildStops(route.points, samples, candidates, {
      from,
      to,
      via: viaPlace,
      countries: route.countries,
      spacingKm: settings.spacing,
    });
  }, [route, from, viaPlace, to, candidates, samples, settings.spacing]);
  // The stops with the chosen nights each ending a day.
  const placed = useMemo(
    () => (listed && route ? withNights(listed, route, viaPlace, settings.nights) : null),
    [listed, route, viaPlace, settings.nights],
  );
  const stops = placed?.stops ?? null;
  const departure = departureInstant(depart) ?? now.getTime();
  const timeline = useMemo(
    () => (placed ? driveDays(placed.stops, settings.drive, placed.nights) : []),
    [placed, settings.drive],
  );
  // Without a departure there are no arrival hours: the graph shows every stop's weather now.
  const times = useMemo(
    () => (timed ? stopTimes(timeline, departure) : null),
    [timed, timeline, departure],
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
  const field = (key: PlaceKey) => {
    const place = draft[key];
    return {
      place: place ? placeText(place) : null,
      clearLabel: place ? t("trip.clear", { name: place.name }) : "",
      pick: (city: City) => setDraft((current) => ({ ...current, [key]: city })),
      clear: () => setDraft((current) => ({ ...current, [key]: null })),
    };
  };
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
  // The days of driving the stops are listed in.
  const drivingDays = stops
    ? tripDays(
        stops,
        timeline,
        times,
        stopRows(stops, times, weather, t, timeZone),
        shownDrive,
        t,
        timeZone,
      )
    : [];
  const changeDrive = (drive: number[]) =>
    startTransition(() => {
      showDrive(drive);
      go({ ...current, drive });
    });
  const ready = Boolean(draft.from && draft.to);
  const changed = !samePlaces(draft, addressPlaces);

  return {
    heading: { title: t("trip.title"), subtitle: t("trip.subtitle") },
    settings: {
      from: field("from"),
      via: field("via"),
      to: field("to"),
      swap: () => setDraft((current) => ({ ...current, from: current.to, to: current.from })),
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
      depart: departField.draft ?? depart,
      changeDepart: (event: ChangeEvent<HTMLInputElement>) => {
        const typed = event.target.value;
        setDepartField((field) => departureTyped(field, typed));
        if (departureInstant(typed) !== null) go({ ...current, depart: typed });
      },
      endDepart: () => setDepartField(departureOnLeave),
      drive: {
        drive: shownDrive,
        daysNeeded: (timeline.at(-1)?.day ?? 0) + 1,
        change: changeDrive,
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
        setDraft(NO_PLACES);
        setDepartField(UNTOUCHED);
      },
      // Finding the same places again only retries a failed search.
      find: () => {
        if (!ready) return;
        // Pins the departure shown, so the trip doesn't leave later as the hour moves on; an
        // untimed trip stays untimed, as `current` carries `timed`. A kept trip's places waiting
        // for this keep its departure as it was, "the next full hour" included.
        const pinned = waiting ? current.depart : (current.depart ?? depart);
        const route = routeOnFind(draft, waiting);
        const nights = nightsOnFind(draft, waiting ?? settings);
        if (changed) go({ ...current, ...draft, depart: pinned, route, nights });
        else if (routes.status === "failed") routes.retry();
      },
    },
    routes: {
      idleNote: routes.status === "idle" ? t(ready ? "trip.notSearched" : "trip.needPlaces") : null,
      loading: routes.status === "loading",
      error: routes.status === "failed" ? t(`trip.${routes.error}`) : null,
      // Only a planner that didn't answer may answer on a second try.
      retryable: routes.status === "failed" && routes.error === "unavailable",
      retry: routes.retry,
      found: found.length > 0,
      cards: routeCards(found, selected, t),
      select: (index: number) => go({ ...current, route: index }),
    },
    graph:
      stops && weather
        ? times
          ? routeGraph(stops, timeline, times, weather, t, timeZone)
          : routeGraphNow(stops, thisHour, weather, t, timeZone)
        : null,
    advice: stops
      ? {
          stops,
          timeline,
          departure: timed ? departure : null,
          now: now.getTime(),
          timeZone,
          leave,
        }
      : null,
    stops: {
      shown: route !== null,
      loading: towns.status === "loading",
      failed: towns.status === "failed",
      retryable: towns.status === "failed" && towns.error === "unavailable",
      retry: towns.retry,
      summary: stops ? t("trip.stopsSummary", { count: stops.length, km: settings.spacing }) : "",
      days: drivingDays,
      oneDay: drivingDays.length <= 1,
      timed,
      drive: shownDrive,
      changeDrive,
      timesIn: t("trip.timesIn", { zone: timeZone }),
      drivingNote:
        driveNote(settings.drive, nightNames, departure, t, timeZone) ?? t("trip.nonStop"),
      setAside: placed ? setAsideNotes(placed.setAside, t) : [],
      credit: towns.status === "done" ? TOWNS_CREDITS[towns.value.source] : null,
      forecastLoading: forecast.status === "loading",
      forecastFailed: forecast.status === "failed",
      retryForecast: forecast.retry,
      list: stops
        ? routeListDraft(
            stops,
            { ...addressPlaces, nights: settings.nights },
            timeline,
            timed ? departure : null,
            timeZone,
          )
        : null,
    },
  };
}
