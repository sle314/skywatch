import type { TownMark, TownOpening } from "@/forecast/town-dialog.helpers";
import type { Translate } from "@/i18n";
import {
  clockTime,
  countryName,
  instantDay,
  instantTime,
  listText,
  sentenceCase,
} from "@/i18n/format";
import { projectOnRoute } from "@/routing/geometry";
import type { Route, RoutingError, TownsSource } from "@/routing/types";
import type { Loaded } from "@/shared/loaded.helpers";
import { distinctRoads } from "@/trip/route-labels";
import {
  legOfRoute,
  type NightEnd,
  type SetAsideNight,
  type Stop,
  type ViaOnRoute,
  weatherAt,
} from "@/trip/stops";
import type { StopTimes } from "@/trip/timeline";
import type { Waiting } from "@/trip/trip-storage";
import {
  type DepartureWindow,
  departureInstant,
  departureInWindow,
  isClockTime,
  type TripNight,
  type TripSettings,
} from "@/trip/trip-url";
import { conditionKind } from "@/weather/conditions";
import {
  type ConditionText,
  chanceMark,
  conditionText,
  rainText,
  temperatureMark,
} from "@/weather/describe";
import { HIGHLIGHTS, type Highlight, highlightsOf, strongWind } from "@/weather/highlights";
import { placeKey, type Span } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

export type TripText = ConditionText &
  Translate<
    | "trip.title"
    | "trip.departureOutside"
    | "trip.departureIncomplete"
    | "trip.subtitle"
    | "trip.clear"
    | "trip.spacingValue"
    | "trip.needPlaces"
    | "trip.notSearched"
    | "trip.routeName"
    | "trip.distance"
    | "trip.durationHours"
    | "trip.durationMinutes"
    | "trip.roads"
    | "trip.noRoads"
    | `trip.${RoutingError}`
    | "trip.stops"
    | "trip.stopsSummary"
    | "trip.kmMark"
    | "town.forecastFor"
    | "town.localTime"
    | "trip.kmFromStart"
    | "trip.beyond"
    | "trip.past"
    | "trip.missing"
    | "trip.timesIn"
    | "trip.nonStop"
    | "trip.drivingDay"
    | "trip.dayHeading"
    | "trip.dayRoute"
    | "trip.dayDrive"
    | "trip.dayTimes"
    | "trip.dayArrives"
    | "trip.dayLeavesAt"
    | "trip.dayHighest"
    | "trip.sleepIn"
    | "trip.sleepBooking"
    | "trip.sleepMaps"
    | "trip.sleepAirbnb"
    | "trip.sleepLinkLabel"
    | "trip.sleepMapsQuery"
    | "trip.altitude"
    | "trip.altitudeLabel"
    | "trip.dayStops"
    | "trip.dayHoursOn"
    | "trip.dayHoursOnAndAfter"
    | "trip.dayHoursEvery"
    | "trip.dayHoursEveryFrom"
    | "trip.dayHoursAsLast"
    | "trip.dayHoursUnit"
    | "trip.dayHoursUnitEvery"
    | "trip.dayHoursNonStop"
    | "trip.nightIn"
    | "trip.nightInLeaves"
    | "trip.driveNote"
    | "trip.nightsDriveNote"
    | "trip.nightsNonStop"
    | "trip.nightOffRoute"
    | "trip.nightChoose"
    | "trip.sleepElsewhereInstead"
    | "trip.sleepElsewhereNear"
    | "trip.nightChosen"
    | "trip.removeNight"
    | "trip.longDay"
    | `trip.highlight.${Highlight}`
    | `trip.highlightRow.${Highlight | "windSustained"}`
    | "trip.highlightLeaving"
    | `trip.highlightCount.${Highlight}`
    | "trip.highlightCountUntil"
    | "trip.driveEndsAt"
    | "trip.driveDayHoursChosen"
    | "trip.nightAtStart"
    | "trip.nightAtEnd"
    | "trip.driveHours"
    | "day.degrees"
    | "day.percent"
    | "day.speed"
    | "day.millimetres"
  >;

/** Why the field last put back what was left in it: a time outside the forecast, or no whole
 * real date (a cleared part, 31 February). */
export type DepartureRefusal = "outside" | "incomplete";

/** The departure field's own state: what is typed (null while it shows the address's), the
 * times written to the address from it since, in order, and why it last put a time back, until
 * one is taken. */
export interface DepartureField {
  draft: string | null;
  written: string[];
  refused: DepartureRefusal | null;
}

export const UNTOUCHED: DepartureField = { draft: null, written: [], refused: null };

/** The field after typing `typed`, which goes to the address when it is a time in `window`. */
export function departureTyped(
  field: DepartureField,
  typed: string,
  window: DepartureWindow,
): DepartureField {
  return departureInWindow(typed, window)
    ? { draft: typed, written: [...field.written, typed], refused: null }
    : { ...field, draft: typed };
}

/**
 * The field once the address's departure changes to `address`. The last time written arriving
 * settles it; an earlier one is the field's own write still catching up, so the draft stays;
 * anything else came from outside (a link, going back, the clock), and the field follows it.
 */
export function departureOnAddress(field: DepartureField, address: string): DepartureField {
  if (field.written.at(-1) === address) {
    // A half-typed time stays while the user is still at it.
    return { ...field, draft: field.draft === address ? null : field.draft, written: [] };
  }
  return field.written.includes(address) ? field : UNTOUCHED;
}

/** The field once left: a half-typed time, or one outside `window`, gives way to the last one
 * written, still on its way, or to the address's, and the field keeps why. Judged on leaving, not
 * while typing, as the browser passes through other dates on the way to one (year 0002, 0020). */
export function departureOnLeave(field: DepartureField, window: DepartureWindow): DepartureField {
  if (field.draft === null || departureInWindow(field.draft, window)) return field;
  return {
    ...field,
    draft: field.written.at(-1) ?? null,
    refused: departureInstant(field.draft) === null ? "incomplete" : "outside",
  };
}

/** The field once the settings fold or open again: the note on why it put a time back has been
 * read by then, and would otherwise stay under the form long after. */
export function departureReasonDropped(field: DepartureField): DepartureField {
  return field.refused === null ? field : { ...field, refused: null };
}

/** The departure every other change writes to the address, so none puts back the one the field
 * replaces: the typed time, else the address's (null for the default). */
export function departureToKeep(
  field: DepartureField,
  address: string | null,
  window: DepartureWindow,
): string | null {
  return departureInWindow(field.draft, window) ? field.draft : address;
}

/** A window bound as its day and time where the viewer is ("Sat, Dec 19", "00:00"). */
function boundText(bound: string) {
  const instant = departureInstant(bound);
  // Every bound is a wall time the window built, so this is only a guard.
  if (instant === null) return { day: bound.slice(0, 10), time: bound.slice(11) };
  return { day: instantDay(instant), time: clockTime(instant) };
}

/** The window's bounds as the departure hint names them. */
export function departureWindowText(window: DepartureWindow) {
  const first = boundText(window.min);
  const last = boundText(window.max);
  return { firstDay: first.day, firstTime: first.time, lastDay: last.day, lastTime: last.time };
}

/** The note under the departure field saying why it put back what was left in it, if it did. */
export function departureHint(
  field: DepartureField,
  window: DepartureWindow,
  t: TripText,
): string | null {
  if (field.refused === "outside") return t("trip.departureOutside", departureWindowText(window));
  if (field.refused === "incomplete") return t("trip.departureIncomplete");
  return null;
}

export type Places = Pick<TripSettings, "from" | "vias" | "to">;

/** Just a trip's places, so nothing else it carries rides along with them. */
export const placesOf = ({ from, vias, to }: Places): Places => ({ from, vias, to });

/** Whether two places are at the same spot, or both unset. */
export const sameSpot = (a: City | null, b: City | null) =>
  a?.latitude === b?.latitude && a?.longitude === b?.longitude;

/** Whether two lists of places to pass hold the same spots in the same order. */
const sameVias = (a: City[], b: City[]) =>
  a.length === b.length && a.every((city, index) => sameSpot(city, b[index] ?? null));

/** Whether a trip's start, places to pass (in order) and end are each at the same spot. */
export const samePlaces = (a: Places, b: Places) =>
  sameSpot(a.from, b.from) && sameVias(a.vias, b.vias) && sameSpot(a.to, b.to);

/** The route Find routes asks for: a kept trip's own while its places wait unchanged, else the
 * first; the view clamps it to the routes found, as a shared link's. */
export function routeOnFind(draft: Places, waiting: Waiting | null): number {
  return waiting && samePlaces(draft, waiting) ? waiting.route : 0;
}

/** Where a night on leg `leg` of a trip passing `before` is among `after`'s legs: after the same
 * place to pass, when each list has it once; else a leg past the last (the night is then placed by
 * its nearest pass on the whole route), as the stretch it was chosen on can't be told. */
function legAmong(before: City[], after: City[], leg: number): number {
  if (leg === 0 || after.length === 0) return 0;
  const passed = before[leg - 1];
  if (!passed) return after.length + 1;
  const indices = (vias: City[]) =>
    vias.flatMap((city, index) => (sameSpot(city, passed) ? [index] : []));
  const [now, ...others] = indices(after);
  const once = indices(before).length === 1 && now !== undefined && others.length === 0;
  return once ? now + 1 : after.length + 1;
}

/** Leg `leg` of a trip passing `legs` places, counted from its other end; one past the last stays
 * past the last, as its stretch can't be told either way round. */
function legSwapped(leg: number, legs: number): number {
  return leg > legs ? legs + 1 : legs - leg;
}

/** The nights Find routes searches with: those of the trip they were chosen on (a kept trip
 * `waiting` for Find, else the one `shown`, whose nights may be ahead of the address's) while its
 * start and destination stay, either way round, as a new stop on the way, route or spacing keeps
 * them on the same trip; none for a new start or destination, whose route the old nights wouldn't
 * lie on. Swapped, the legs count from the other end; with other stops on the way, each night
 * keeps the stretch after the same stop, or is placed by its nearest pass when that is gone. */
export function nightsOnFind(
  draft: Places,
  waiting: Waiting | null,
  shown: Pick<TripSettings, "from" | "vias" | "to" | "nights">,
): TripSettings["nights"] {
  const trip = waiting ?? shown;
  const kept = sameSpot(draft.from, trip.from) && sameSpot(draft.to, trip.to);
  const swapped = sameSpot(draft.from, trip.to) && sameSpot(draft.to, trip.from);
  if (!kept && !swapped) return [];
  if (kept && sameVias(draft.vias, trip.vias)) return trip.nights;
  if (swapped && sameVias(draft.vias, trip.vias.toReversed())) {
    const legs = draft.vias.length;
    return trip.nights.map((night) => ({ ...night, leg: legSwapped(night.leg, legs) }));
  }
  const before = kept ? trip.vias : trip.vias.toReversed();
  const legBefore = (leg: number) => (kept ? leg : legSwapped(leg, trip.vias.length));
  return trip.nights.map((night) => ({
    ...night,
    leg: legAmong(before, draft.vias, legBefore(night.leg)),
  }));
}

/** The leg a night chosen `km` along the shown route is on: the stops on the way before it, also
 * on a route that doesn't turn back, so the night keeps its stretch once a new search does. */
export function legAt(vias: ViaOnRoute[], km: number): number {
  return vias.filter((via) => via.at.km < km).length;
}

/** The night a stop's button chooses: its name, country and spot, on the leg the stop is on. */
export function stopNight(stop: Stop, vias: ViaOnRoute[]): TripNight {
  return {
    place: {
      id: `${stop.latitude}-${stop.longitude}`,
      name: stop.name,
      country: countryName(stop.countryCode),
      latitude: stop.latitude,
      longitude: stop.longitude,
    },
    leg: legAt(vias, stop.km),
  };
}

/** Closer than this to the way out as well, a place found by search is a night on the way out. */
const NEARER_PASS_KM = 1;

/** The night a place found by search chooses: on a route that turns back at a stop on the way,
 * on the leg passing nearest the place, an earlier one winning when about as near, as a place
 * only a later leg passes would be off the earlier ones; else on the leg where the route passes
 * nearest it. */
export function searchedNight(
  route: Pick<Route, "points"> | null,
  vias: ViaOnRoute[],
  place: City,
): TripNight {
  if (!route) return { place, leg: 0 };
  if (!vias.some((via) => via.turnsBack)) {
    const projection = projectOnRoute(route.points, place);
    return { place, leg: projection ? legAt(vias, projection.at.km) : 0 };
  }
  let best: { leg: number; offRoadKm: number } | null = null;
  for (let leg = 0; leg <= vias.length; leg += 1) {
    const projection = projectOnRoute(legOfRoute(route.points, vias, leg), place);
    if (projection && (!best || projection.offRoadKm + NEARER_PASS_KM < best.offRoadKm)) {
      best = { leg, offRoadKm: projection.offRoadKm };
    }
  }
  return { place, leg: best?.leg ?? 0 };
}

/** The trip's nights with `night` added at stop `index`: those ending a day in route order,
 * then those set aside, so the address reads in the trip's order. */
export function nightsWith(
  ends: NightEnd[],
  setAside: SetAsideNight[],
  night: TripNight,
  index: number,
): TripNight[] {
  const ordered = [...ends, { night, index }].sort((a, b) => a.index - b.index);
  return [...ordered.map((end) => end.night), ...setAside.map((aside) => aside.night)];
}

/** The trip's nights without those ending the day at stop `index`. */
export function nightsWithout(nights: TripNight[], ends: NightEnd[], index: number): TripNight[] {
  const dropped = new Set(ends.flatMap((end) => (end.index === index ? [end.night] : [])));
  return nights.filter((night) => !dropped.has(night));
}

/** "Zagreb, Croatia" */
export function placeText(place: City): string {
  return place.country ? `${place.name}, ${place.country}` : place.name;
}

/** "25 h 40 min", or "40 min" under an hour. */
export function durationText(seconds: number, t: TripText): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0
    ? t("trip.durationHours", { hours, minutes: minutes % 60 })
    : t("trip.durationMinutes", { minutes });
}

/** One card per route found, each with what tells it apart. */
export function routeCards(routes: Route[], selected: number, t: TripText) {
  return routes.map((route, index) => {
    const roads = distinctRoads(routes, index);
    return {
      id: route.id,
      index,
      selected: index === selected,
      name: t("trip.routeName", { number: index + 1 }),
      distance: t("trip.distance", { km: route.distanceKm }),
      duration: durationText(route.durationSeconds, t),
      roads: roads.length > 0 ? t("trip.roads", { roads: roads.join(" · ") }) : t("trip.noRoads"),
      // A route that dips back into a country it left names it once.
      countries: [...new Set(route.countries.map((country) => country.code))]
        .map(countryName)
        .join(" → "),
    };
  });
}

function weatherView(weather: TimedWeather, t: TripText) {
  return {
    kind: conditionKind(weather.code),
    condition: conditionText(weather.code, t),
    temperature: temperatureMark(weather.temperature, t),
    rain: weather.precipitation === null ? null : rainText(weather.precipitation, t),
    chance:
      weather.precipitationProbability === null
        ? null
        : chanceMark(weather.precipitationProbability, t),
    wind: t("day.speed", { value: weather.windSpeed }),
  };
}

/** What a stop's weather brings of the kinds ticked, as one sentence ("Rain and strong wind
 * (gusts 65 km/h)"), or null when it brings none of them. */
export function highlightView(weather: TimedWeather, ticked: readonly Highlight[], t: TripText) {
  const types = highlightsOf(weather).filter((type) => ticked.includes(type));
  if (types.length === 0) return null;
  const words = types.map((type) => {
    if (type !== "wind") return t(`trip.highlightRow.${type}`);
    const wind = strongWind(weather);
    return wind?.measure === "gusts"
      ? t("trip.highlightRow.wind", { speed: wind.speed })
      : t("trip.highlightRow.windSustained", { speed: weather.windSpeed });
  });
  return { types, text: sentenceCase(listText(words)) };
}

export type HighlightView = NonNullable<ReturnType<typeof highlightView>>;

/** A highlight seen as the stop is left ("Rain on leaving"), as its row shows no weather to
 * tell it by. */
const leavingView = (view: HighlightView | null, t: TripText) =>
  view && { ...view, text: t("trip.highlightLeaving", { highlight: view.text }) };

const UNJUDGED: {
  beyondForecast: boolean;
  highlight: HighlightView | null;
  leavingHighlight: HighlightView | null;
} = { beyondForecast: false, highlight: null, leavingHighlight: null };

/** Whether the Highlight checkboxes are worth showing: while the forecast loads, and once it is
 * in only when some stop's arrival has weather to colour (not failed, nor all past it). */
export const canHighlight = (
  forecast: Loaded<unknown, unknown>["status"],
  rows: readonly { weather: unknown }[],
) => forecast === "loading" || (forecast === "done" && rows.some((row) => row.weather !== null));

/** The Highlight checkboxes, one per kind, ticked as `ticked` holds. */
export const highlightOptions = (ticked: readonly Highlight[], t: TripText) =>
  HIGHLIGHTS.map((type) => ({
    type,
    label: t(`trip.highlight.${type}`),
    checked: ticked.includes(type),
  }));

/** A stop's name, or "Km 255" for a km mark. */
export const stopName = (stop: Stop, t: TripText) =>
  stop.kind === "mark" ? t("trip.kmMark", { km: stop.km }) : stop.name;

/** "15:30 local" for an instant at a stop in `zone`, or null when its clock reads the same as
 * `timeZone`'s (the times shown) or its zone isn't known. */
export function localTimeText(
  at: number,
  zone: string | null,
  t: TripText,
  timeZone?: string,
): string | null {
  if (zone === null) return null;
  const local = clockTime(at, zone);
  return local === clockTime(at, timeZone) ? null : t("town.localTime", { time: local });
}

/** A stop's row's id, kept while the stop stays where it is though the stops before it change
 * (a night dropped plans them again): a town the route comes back past is listed again, further
 * on, so its id alone isn't unique. */
export const stopRowId = (stop: Stop) => `${stop.id}@${stop.km}`;

/**
 * The list of stops: where, how far, when the car gets there and the weather then. `times`
 * holds the instants, null without a departure, when the rows are the places alone. `forecast`
 * holds each stop's hours and the days they were asked over, or null while loading, and each
 * stop's zone, so a row whose clock reads otherwise than `timeZone`'s also gives its own. A row's
 * `highlight` tells the `ticked` weather at its arrival; a night's stop's `leavingHighlight`,
 * the weather when it is left the next morning, which belongs to the next day.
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
  return stops.map((stop, index) => {
    const name = stopName(stop, t);
    const zone = forecast?.zones?.[index] ?? null;
    const arrival = times?.arrivals[index];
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
      km: t("trip.kmFromStart", { km: stop.km }),
      zone,
      localTime: arrival === undefined ? null : localTimeText(arrival, zone, t, timeZone),
      altitude:
        stop.altitude === null
          ? null
          : {
              text: t("trip.altitude", { metres: stop.altitude }),
              label: t("trip.altitudeLabel", { metres: stop.altitude }),
            },
    };
    if (arrival === undefined) {
      return { ...place, time: null, weather: null, note: null, ...UNJUDGED };
    }
    const hours = forecast?.hours[index] ?? [];
    const at = forecast ? weatherAt(hours, arrival, forecast.days) : null;
    const leaves = times?.leaves[index];
    const leaving = forecast && leaves != null ? weatherAt(hours, leaves, forecast.days) : null;
    return {
      ...place,
      time: clockTime(arrival, timeZone),
      weather: at?.status === "found" ? weatherView(at.weather, t) : null,
      note: at && at.status !== "found" ? t(`trip.${at.status}`) : null,
      beyondForecast: at?.status === "beyond",
      highlight: at?.status === "found" ? highlightView(at.weather, ticked, t) : null,
      leavingHighlight:
        leaving?.status === "found"
          ? leavingView(highlightView(leaving.weather, ticked, t), t)
          : null,
    };
  });
}

export type StopRow = ReturnType<typeof stopRows>[number];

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

/** Day 1's leaving time `time` as a departure, on the date of the one being edited (`editing`,
 * null when none is) or else of the one shown (`shown`); null when that departure is it already,
 * or for a `time` that isn't "HH:MM". */
export function dayOneDeparture(
  time: string,
  editing: string | null,
  shown: string,
): string | null {
  if (!isClockTime(time)) return null;
  const departure = editing ?? shown;
  const next = `${departure.slice(0, 10)}T${time}`;
  return next === departure ? null : next;
}

/** The leaving times with day `day`'s (from 2) set to `time`, null for the departure's: the
 * stored departure's time of day (`depart`, null when none is stored) is kept as null, as the
 * address writes it, so moving the departure moves that day too; trailing nulls are dropped, and
 * so are the times of days past the trip's `days`, which would apply to another stretch once the
 * days are counted again. A `time` that isn't "HH:MM" changes nothing. */
export function leaveAtWith(
  leaveAt: readonly (string | null)[],
  day: number,
  time: string | null,
  depart: string | null,
  days: number,
): (string | null)[] {
  if (time !== null && !isClockTime(time)) return [...leaveAt];
  const next = Array.from(
    { length: Math.max(leaveAt.length, day - 1) },
    (_, index) => leaveAt[index] ?? null,
  );
  next[day - 2] = time === depart?.slice(11) ? null : time;
  const kept = next.slice(0, Math.max(0, days - 1));
  while (kept.length > 0 && kept.at(-1) === null) kept.pop();
  return kept;
}

/** "Drives 4 h, 8 h, 3 h a day, each day leaving at 08:00", led by the places of the chosen
 * nights that end a day (`nights`) when there are any, and "leaving at 08:00 unless a day says
 * otherwise" when a later day leaves at its own time (`leaveAt`); null when driving without
 * stops. */
export function driveNote(
  drive: number[],
  nights: string[],
  departure: number,
  t: TripText,
  timeZone?: string,
  leaveAt: readonly (string | null)[] = [],
): string | null {
  const time = clockTime(departure, timeZone);
  const departs = instantTime(departure, timeZone);
  const own = String(leaveAt.some((entry) => entry !== null && entry !== departs));
  const hours = drive.map((hours) => t("trip.driveHours", { hours })).join(", ");
  if (nights.length === 0) {
    return drive.length === 0 ? null : t("trip.driveNote", { hours, time, own });
  }
  const places = listText(nights);
  return drive.length === 0
    ? t("trip.nightsNonStop", { places, time, own })
    : t("trip.nightsDriveNote", { places, hours, time, own });
}

/** The credit each town source's licence asks for wherever its names are shown: GeoNames' CC BY
 * 4.0 and OpenStreetMap's ODbL. */
export const TOWNS_CREDITS = {
  geonames: { message: "creditGeoNames", href: "https://www.geonames.org/" },
  openstreetmap: {
    message: "creditOpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
  },
} as const satisfies Record<TownsSource, { message: string; href: string }>;
