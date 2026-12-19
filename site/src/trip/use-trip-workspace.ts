import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ChangeEvent, use, useMemo, useState } from "react";
import { browser } from "react-dom";
import { loadRoutes, loadTowns } from "@/routing/route-api";
import type { Route, RoutingError, Town, TownsError, TownsSource } from "@/routing/types";
import { sliderValue } from "@/shared/slider-value";
import { useClock } from "@/shared/use-clock";
import { useLoaded } from "@/shared/use-loaded";
import {
  buildStops,
  hoursByStop,
  stopsWithin,
  townRadiusKm,
  tripSamples,
  tripSpan,
} from "@/trip/stops";
import {
  departureInstant,
  nextFullHour,
  parseTrip,
  type TripSettings,
  tripQuery,
} from "@/trip/trip-url";
import {
  departureOnAddressChange,
  departureOnLeave,
  departureToKeep,
  pendingAfterTyping,
  placeText,
  routeCards,
  stopRows,
  TOWNS_CREDITS,
  type TripText,
} from "@/trip/trip-workspace.helpers";
import { loadRouteForecast } from "@/weather/forecast-store";
import { forecastDays, routeForecastKey } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

type Places = Pick<TripSettings, "from" | "via" | "to">;
type PlaceKey = keyof Places;

const sameSpot = (a: City | null, b: City | null) =>
  a?.latitude === b?.latitude && a?.longitude === b?.longitude;
const samePlaces = (a: Places, b: Places) =>
  sameSpot(a.from, b.from) && sameSpot(a.via, b.via) && sameSpot(a.to, b.to);

export function useTripWorkspace(t: TripText) {
  // The departure defaults to the next hour where the viewer is, so only the browser can render.
  use(browser("The departure time defaults to the next hour in the viewer's time zone."));
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Parsed once per address, so the places keep their identity for the memos below.
  const settings = useMemo(() => parseTrip(searchParams), [searchParams]);
  // Moves on each hour, so the default departure on a page left open isn't in the past.
  const now = useClock("hour");
  const depart = settings.depart ?? nextFullHour(now);
  // Places being chosen; routes are found only for the ones in the address, which "Find routes"
  // or a shared link sets.
  const addressPlaces: Places = { from: settings.from, via: settings.via, to: settings.to };
  const [draft, setDraft] = useState<Places>(addressPlaces);
  // When the address's places change (a link, a find), the fields show them again.
  const [followed, setFollowed] = useState<Places>(addressPlaces);
  if (!samePlaces(followed, addressPlaces)) {
    setFollowed(addressPlaces);
    setDraft(addressPlaces);
  }

  // The slider shows the value being dragged; the address, and so the towns, change on release.
  const [spacing, setSpacing] = useState(settings.spacing);
  const [followedSpacing, setFollowedSpacing] = useState(settings.spacing);
  if (followedSpacing !== settings.spacing) {
    setFollowedSpacing(settings.spacing);
    setSpacing(settings.spacing);
  }

  // The departure field shows what is typed, each valid time going to the address; an address
  // still on an earlier keystroke never undoes a later one. State, not a ref, as render reads it.
  const [typedDepart, setTypedDepart] = useState(depart);
  const [editingDepart, setEditingDepart] = useState(false);
  const [pendingDepart, setPendingDepart] = useState<string | null>(null);
  const [followedDepart, setFollowedDepart] = useState(depart);
  if (followedDepart !== depart) {
    const field = { typed: typedDepart, pending: pendingDepart, editing: editingDepart };
    const next = departureOnAddressChange(field, depart);
    setFollowedDepart(depart);
    setTypedDepart(next.typed);
    setPendingDepart(next.pending);
  }
  // What every change is written onto, so none puts back a departure still on its way.
  const current = { ...settings, depart: departureToKeep(typedDepart, settings.depart, depart) };

  const go = (next: TripSettings) => {
    const query = tripQuery(next);
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const { from, via, to } = settings;
  const points = from && to ? [from, ...(via ? [via] : []), to] : null;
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
  const towns = useLoaded<{ towns: (Town | null)[]; source: TownsSource }, TownsError>(
    townsKey,
    async () => {
      const result = await loadTowns(samples.slice(1, -1), radiusKm);
      return result.ok ? { ok: true, value: result } : result;
    },
  );

  // Without town names the trip is still listed, by km along the way.
  const named = towns.status === "done" ? towns.value.towns : null;
  const unnamed = towns.status === "failed";
  const townList = useMemo(
    () => named ?? (unnamed ? samples.slice(1, -1).map(() => null) : null),
    [named, unnamed, samples],
  );
  const stops = useMemo(
    () =>
      route && from && to && townList
        ? buildStops(samples, townList, { from, to, countries: route.countries })
        : null,
    [route, from, to, townList, samples],
  );
  const departure = departureInstant(depart) ?? now.getTime();
  const days = stops ? forecastDays(tripSpan(stops, departure), now.getTime()) : null;
  // Stops reached before or beyond the forecast's days say so without being asked about.
  const asked = stops && days ? stopsWithin(stops, departure, days) : [];
  const forecastKey = days ? routeForecastKey(asked, days) : null;
  const forecast = useLoaded<TimedWeather[][], "unavailable">(forecastKey, async () => {
    const result = days ? await loadRouteForecast(asked, days) : null;
    return result?.ok ? result : { ok: false, error: "unavailable" };
  });
  const field = (key: PlaceKey) => {
    const place = draft[key];
    return {
      place: place ? placeText(place) : null,
      clearLabel: place ? t("trip.clear", { name: place.name }) : "",
      pick: (city: City) => setDraft((current) => ({ ...current, [key]: city })),
      clear: () => setDraft((current) => ({ ...current, [key]: null })),
    };
  };
  const ready = Boolean(draft.from && draft.to);
  const changed = !samePlaces(draft, addressPlaces);

  return {
    heading: { title: t("trip.title"), subtitle: t("trip.subtitle") },
    settings: {
      from: field("from"),
      via: field("via"),
      to: field("to"),
      swap: () => setDraft((current) => ({ ...current, from: current.to, to: current.from })),
      depart: typedDepart,
      changeDepart: (event: ChangeEvent<HTMLInputElement>) => {
        const typed = event.target.value;
        setTypedDepart(typed);
        if (departureInstant(typed) === null) return;
        setPendingDepart(pendingAfterTyping(typed, depart, pendingDepart));
        go({ ...current, depart: typed });
      },
      startDepart: () => setEditingDepart(true),
      endDepart: () => {
        setEditingDepart(false);
        setTypedDepart(departureOnLeave(typedDepart, pendingDepart ?? depart));
      },
      spacing,
      spacingText: t("trip.spacingValue", { km: spacing }),
      changeSpacing: (value: number | readonly number[]) =>
        setSpacing(sliderValue(value, settings.spacing)),
      commitSpacing: (value: number | readonly number[]) =>
        go({ ...current, spacing: sliderValue(value, settings.spacing) }),
      canFind: ready,
      // Finding the same places again only retries a failed search.
      find: () => {
        if (!ready) return;
        if (changed) go({ ...current, ...draft, depart: current.depart ?? depart, route: 0 });
        else if (routes.status === "failed") routes.retry();
      },
    },
    routes: {
      idle: routes.status === "idle",
      loading: routes.status === "loading",
      error: routes.status === "failed" ? t(`trip.${routes.error}`) : null,
      // Only a planner that didn't answer may answer on a second try.
      retryable: routes.status === "failed" && routes.error === "unavailable",
      retry: routes.retry,
      found: found.length > 0,
      cards: routeCards(found, selected, t),
      select: (index: number) => go({ ...current, route: index }),
    },
    stops: {
      shown: route !== null,
      loading: towns.status === "loading",
      failed: towns.status === "failed",
      retryable: towns.status === "failed" && towns.error === "unavailable",
      retry: towns.retry,
      summary: stops ? t("trip.stopsSummary", { count: stops.length, km: settings.spacing }) : "",
      rows: stops
        ? stopRows(
            stops,
            departure,
            forecast.status === "done" && days
              ? { days, hours: hoursByStop(stops, departure, days, forecast.value) }
              : null,
            t,
          )
        : [],
      credit: towns.status === "done" ? TOWNS_CREDITS[towns.value.source] : null,
      forecastLoading: forecast.status === "loading",
      forecastFailed: forecast.status === "failed",
      retryForecast: forecast.retry,
    },
  };
}
