import type { TownMark, TownOpening } from "@/forecast/town-dialog.helpers";
import { clockTime, countryName } from "@/i18n/format";
import type { StopTimes } from "@/trip/days/timeline";
import {
  type HighlightView,
  highlightView,
  leavingView,
} from "@/trip/stops/highlight-view.helpers";
import { type Stop, type WeatherAt, weatherAt } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";
import { conditionKind } from "@/weather/conditions";
import {
  chanceMark,
  conditionText,
  rainAmount,
  rainText,
  temperatureMark,
} from "@/weather/describe";
import type { Highlight } from "@/weather/highlights";
import { placeKey, type Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

function weatherView(weather: TimedWeather, t: TripText) {
  return {
    kind: conditionKind(weather.code),
    condition: conditionText(weather.code, t),
    temperature: temperatureMark(weather.temperature, t),
    // Only where it rains: a dry stop's row stays short.
    rain:
      weather.precipitation !== null && rainAmount(weather.precipitation) > 0
        ? rainText(weather.precipitation, t)
        : null,
    chance:
      weather.precipitationProbability === null
        ? null
        : chanceMark(weather.precipitationProbability, t),
    wind: t("day.speed", { value: weather.windSpeed }),
  };
}

/** The weather a row shows for an hour, or why it has none. */
const weatherLine = (at: WeatherAt | null, t: TripText) => ({
  weather: at?.status === "found" ? weatherView(at.weather, t) : null,
  note: at && at.status !== "found" ? t(`trip.${at.status}`) : null,
  beyondForecast: at?.status === "beyond",
});

type WeatherLine = ReturnType<typeof weatherLine>;

const NO_WEATHER: WeatherLine = { weather: null, note: null, beyondForecast: false };

const UNJUDGED: WeatherLine & {
  highlight: HighlightView | null;
  leaving: WeatherLine;
  leavingHighlight: HighlightView | null;
} = { ...NO_WEATHER, highlight: null, leaving: NO_WEATHER, leavingHighlight: null };

/** A stop's name, or "Km 255" for a km mark. */
export const stopName = (stop: Stop, t: TripText) =>
  stop.kind === "mark" ? t("trip.kmMark", { km: stop.km }) : stop.name;

/** The trip's start, whose clock a time in another zone is also given by. Until the start's own
 * zone is known the viewer's stands in, named as theirs. `known` once any stop's zone is: before
 * that every time is the viewer's, as the note under the list says. */
interface Origin {
  zone?: string;
  name: string;
  known: boolean;
}

export const originOf = (
  rows: { zone: string | null; name: string }[],
  t: TripText,
  timeZone?: string,
): Origin => {
  const own = rows[0]?.zone;
  return {
    zone: own ?? timeZone,
    name: own ? (rows[0]?.name ?? "") : t("trip.yourZone"),
    known: rows.some((row) => row.zone !== null),
  };
};

/** An instant by the clock where it happens, as a driver there reads it, and the start's time
 * where that reads otherwise (`atOrigin`), so a zone crossed never goes unnoticed. A place whose
 * zone isn't known goes by the start's, flagged `unsure`. */
export function stopClock(at: number, zone: string | null, origin: Origin) {
  const atOrigin = clockTime(at, origin.zone);
  const time = zone === null ? atOrigin : clockTime(at, zone);
  return { time, atOrigin: time === atOrigin ? null : atOrigin, unsure: zone === null };
}

/** How many zones a country has, where the browser can tell (not every one can). */
function zoneCount(country: string): number | null {
  const locale = new Intl.Locale("und", { region: country }) as Intl.Locale & {
    getTimeZones?: () => string[];
    timeZones?: string[];
  };
  return (locale.getTimeZones?.() ?? locale.timeZones)?.length ?? null;
}

/** Along the road, how far a stop in a country of several zones may borrow a zone. */
const NEAR_KM = 150;

/** Each stop's zone, as the forecast gave it, or else, for a stop past it, the zone of its
 * country's stops when they all share one and the country has only that one; in a country of
 * several (the US, or Portugal with the Azores), the nearest of its known stops' along the road,
 * within NEAR_KM. Null where none is known. */
export function filledZones(stops: Stop[], zones: readonly (string | null)[] = []) {
  const known = stops.flatMap((stop, index) => {
    const zone = zones[index];
    return zone ? [{ stop, zone }] : [];
  });
  return stops.map((stop, index) => {
    const own = zones[index];
    if (own) return own;
    const same = known.filter((entry) => entry.stop.countryCode === stop.countryCode);
    const shared = new Set(same.map((entry) => entry.zone));
    if (shared.size === 1 && zoneCount(stop.countryCode) === 1) return same[0]?.zone ?? null;
    const nearest = same.reduce<{ zone: string; km: number } | null>((best, entry) => {
      const km = Math.abs(entry.stop.km - stop.km);
      return km <= NEAR_KM && (best === null || km < best.km) ? { zone: entry.zone, km } : best;
    }, null);
    return nearest?.zone ?? null;
  });
}

/** The start's time for a stop in another zone: in full, "Other time zone: 13:00 in Zagreb",
 * and short for under the row's time, "13:00 Zagreb"; or that the stop's own zone isn't known
 * while others' are. Null in the start's zone or with no time. */
export const otherZoneText = (
  clock: ReturnType<typeof stopClock> | null,
  origin: Origin,
  t: TripText,
) =>
  clock?.unsure && origin.known
    ? {
        text: t("trip.zoneUnknown", { place: origin.name }),
        short: t("trip.zoneUnknownShort", { place: origin.name }),
      }
    : clock?.atOrigin == null
      ? null
      : {
          text: t("trip.otherZone", { time: clock.atOrigin, place: origin.name }),
          short: t("trip.otherZoneShort", { time: clock.atOrigin, place: origin.name }),
        };

/** A stop's row's id, kept while the stop stays where it is though the stops before it change
 * (a night dropped plans them again): a town the route comes back past is listed again, further
 * on, so its id alone isn't unique. */
export const stopRowId = (stop: Stop) => `${stop.id}@${stop.km}`;

/**
 * The list of stops: where, how far, when the car gets there and the weather then. `times`
 * holds the instants, null without a departure, when the rows are the places alone. `forecast`
 * holds each stop's hours and the days they were asked over, or null while loading, and each
 * stop's zone: a row's time is its own place's, with the start's beside it where they differ
 * (`timeZone`, the viewer's, stands in for the start's until that is known). A row's
 * `highlight` tells the `ticked` weather at its arrival; a night's stop's `leaving` weather and
 * `leavingHighlight`, the weather when it is left the next morning, belong to the next day.
 */
export function stopRows(
  {
    stops,
    times,
    forecast,
    timeZone,
    ticked = [],
  }: {
    stops: Stop[];
    times: StopTimes | null;
    forecast: { days: Span; hours: TimedWeather[][]; zones?: (string | null)[] } | null;
    timeZone?: string;
    ticked?: readonly Highlight[];
  },
  t: TripText,
) {
  const zones = filledZones(stops, forecast?.zones);
  const origin = originOf(
    stops.map((stop, index) => ({ zone: zones[index] ?? null, name: stopName(stop, t) })),
    t,
    timeZone,
  );
  return stops.map((stop, index) => {
    const name = stopName(stop, t);
    const zone = zones[index] ?? null;
    const arrival = times?.arrivals[index];
    const clock = arrival === undefined ? null : stopClock(arrival, zone, origin);
    const place = {
      id: stopRowId(stop),
      index,
      chosen:
        stop.kind === "start" ||
        stop.kind === "via" ||
        stop.kind === "end" ||
        stop.kind === "night",
      name,
      townLabel: t("town.forecastFor", { place: name }),
      country: countryName(stop.countryCode),
      tripKm: t("trip.kmFromStart", { km: stop.km }),
      zone,
      otherZone: otherZoneText(clock, origin, t),
      altitude: stop.altitude === null ? null : t("trip.altitude", { metres: stop.altitude }),
    };
    if (arrival === undefined) {
      return { ...place, time: null, ...UNJUDGED };
    }
    const hours = forecast?.hours[index] ?? [];
    const at = forecast ? weatherAt(hours, arrival, forecast.days) : null;
    const leaves = times?.leaves[index];
    // A stop reached before the forecast's first day has no hours asked, though it may be left
    // within it: without hours, its leaving is left unjudged rather than called beyond.
    const atLeaving =
      forecast && leaves != null && hours.length > 0
        ? weatherAt(hours, leaves, forecast.days)
        : null;
    return {
      ...place,
      time: clock?.time ?? clockTime(arrival, origin.zone),
      ...weatherLine(at, t),
      highlight: at?.status === "found" ? highlightView(at.weather, ticked, t) : null,
      leaving: weatherLine(atLeaving, t),
      leavingHighlight:
        atLeaving?.status === "found"
          ? leavingView(highlightView(atLeaving.weather, ticked, t), t)
          : null,
    };
  });
}

export type StopRow = ReturnType<typeof stopRows>[number];

/** What the town dialog would show for the stop at an index; null once it is gone. */
export type TownAt = (index: number) => TownOpening | null;

/** Opens the forecast of the stop at an index, on `date` when given, focus going back to `opener`
 * on close. */
export type OpenTown = (index: number, opener: HTMLElement, date?: string) => void;

/** A stop opened in the town dialog: its forecast at its own spot, with when the car gets there
 * and, at a night's stop, leaves the next morning; the start is only left, and has no km or
 * arrival to tell. */
export function townOpening(
  stop: Stop,
  index: number,
  times: StopTimes | null,
  t: TripText,
  opener: HTMLElement | null,
): TownOpening {
  const arrival = times?.arrivals[index];
  const leaves = times?.leaves[index];
  const start = stop.kind === "start";
  const marks: TownMark[] = [];
  if (arrival !== undefined) marks.push({ kind: start ? "leave" : "arrive", at: arrival });
  if (leaves != null) marks.push({ kind: "leave", at: leaves });
  return {
    // Stop ids repeat across trips ("start", "km-255"), and the forecast is kept by id.
    place: {
      id: placeKey(stop),
      name: stopName(stop, t),
      country: countryName(stop.countryCode),
      latitude: stop.latitude,
      longitude: stop.longitude,
    },
    km: start ? null : stop.km,
    kmMark: stop.kind === "mark",
    timed: start ? null : times !== null,
    marks,
    date: null,
    reach: null,
    opener,
  };
}
