import { localDay } from "@/i18n/format";
import { MAX_ROUTE_POINTS } from "@/routing/api.helpers";
import { HOUR_MS, nextHourStart } from "@/shared/clock";
import { firstForecastHour, lastForecastHour } from "@/weather/open-meteo.helpers";
import type { City } from "@/weather/types";

// A trip's settings live in the address, so a trip can be bookmarked and shared:
// ?from=Zagreb,Croatia,45.81444,15.97798&to=…&via=…&via=…&depart=2026-12-20T08:00&spacing=50&route=1
// (a via= per place to pass, in order)
// (depart=none for a trip without a departure; no depart at all means the next full hour),
// and &drive=4,8,3 for the hours driven each day (none: without overnight stops), &leave=,06:00
// for the time of day each day from day 2 leaves at (blank: the departure's), and a
// &night=Lyon,France,45.76,4.83 per place a night is chosen at (",N" after it, N from 2: chosen
// on the N-th stretch between places to pass, for a route that turns back at one and passes
// some places twice; ",2" is the way back from a single place to pass).

export const SPACING_KM = { min: 25, max: 200, step: 25, default: 50 } as const;

/** The most places to pass the address keeps: what one route search takes besides its ends. It
 * bounds the address's length and a search's cost, and no real trip comes near it. */
export const MAX_VIAS = MAX_ROUTE_POINTS - 2;

/** Hours driven in a day, and how many days can be listed (the last repeats after them). */
export const DRIVE_HOURS = { min: 0.5, max: 16, step: 0.5, default: 8, days: 14 } as const;

/** How many days after the first can have a leaving time of their own: days 2 to 14. Later days
 * leave at the departure's time, as a trailing default is never written, so the last entry
 * can't repeat as the hours' does. */
export const LEAVE_DAYS = DRIVE_HOURS.days - 1;

export interface TripSettings {
  from: City | null;
  /** The places to pass, in order. */
  vias: City[];
  to: City | null;
  /** False for a trip without a departure: its towns alone, with no times or weather. */
  timed: boolean;
  /** Local wall time where the viewer is, "2026-12-20T08:00"; null for the next full hour. Not
   * written to the address while untimed. */
  depart: string | null;
  spacing: number;
  /** Which of the routes found is chosen, 0 for the first. */
  route: number;
  /** Hours driven each day, the last repeating for later days; empty to drive without stops. */
  drive: number[];
  /** Places chosen to spend a night at, at most `DRIVE_HOURS.days`. */
  nights: TripNight[];
  /** The time of day ("06:00") each day from day 2 leaves at, null for the departure's time. */
  leaveAt: (string | null)[];
}

/** A place chosen to spend a night at, and the stretch of the route it was chosen on: 0 from the
 * start to the first stop on the way, `i` from stop `i - 1` to stop `i`, the last to the end. It
 * tells two passes apart on a route that turns back at a stop and passes some places twice. */
export interface TripNight {
  place: City;
  leg: number;
}

interface Params {
  get(name: string): string | null;
  getAll(name: string): string[];
}

const coordinate = (value: number) => String(Math.round(value * 100_000) / 100_000);

/** "Zagreb,Croatia,45.81444,15.97798": the numbers are read from the end, so a name may hold
 * commas. */
export function placeParam(place: City): string {
  return [place.name, place.country, coordinate(place.latitude), coordinate(place.longitude)].join(
    ",",
  );
}

// Number("") is 0, so a blank coordinate would otherwise land on the equator or the meridian.
const numberOf = (text: string | undefined) => (text?.trim() ? Number(text) : Number.NaN);

export function parsePlace(value: string | null): City | null {
  if (!value) return null;
  const parts = value.split(",");
  if (parts.length < 4) return null;
  const longitude = numberOf(parts.at(-1));
  const latitude = numberOf(parts.at(-2));
  const country = parts.at(-3) ?? "";
  const name = parts.slice(0, -3).join(",").trim();
  // NaN fails both comparisons.
  const onEarth = Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  if (!name || !onEarth) return null;
  return { id: `${latitude}-${longitude}`, name, country: country.trim(), latitude, longitude };
}

/** The night's field after its place is its leg plus one, written only past the first leg; so
 * an address from before many stops on the way, whose ",2" meant the way back from the one, reads
 * as leg 1, the same stretch. */
const nightParam = (night: TripNight) =>
  night.leg > 0 ? `${placeParam(night.place)},${night.leg + 1}` : placeParam(night.place);

/** The leg a night's field names: a whole number from 2 (leg 1); anything else is the first leg. */
function legOf(field: string): number {
  const written = /^\d+$/.test(field) ? Number(field) : 0;
  return Number.isSafeInteger(written) && written >= 2 ? written - 1 : 0;
}

/** A night's place, read with its leg when a field follows the place's coordinates. */
function parseNight(value: string): TripNight | null {
  const cut = value.lastIndexOf(",");
  const before = cut < 0 ? null : parsePlace(value.slice(0, cut));
  if (before && value.split(",").length > 4) {
    return { place: before, leg: legOf(value.slice(cut + 1)) };
  }
  const place = parsePlace(value);
  return place ? { place, leg: 0 } : null;
}

const UNTIMED = "none";

/** Every query key the trip's address is written with, by `tripQuery` and read by `parseTrip`. */
export const TRIP_PARAMS = [
  "from",
  "via",
  "to",
  "depart",
  "spacing",
  "route",
  "drive",
  "night",
  "leave",
] as const;

const TRIP_KEYS: ReadonlySet<string> = new Set(TRIP_PARAMS);

export const isTripKey = (key: string) => TRIP_KEYS.has(key);

/** The trip's own keys of an address, so what reads the trip can ignore the rest. */
export function tripParamsQuery(params: Iterable<[string, string]>): string {
  const trip = new URLSearchParams();
  for (const [key, value] of params) if (isTripKey(key)) trip.append(key, value);
  return trip.toString();
}

const DEPART = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

// Date reads years 0–99 as 19xx, and the trip's day arithmetic breaks on years under four
// digits; no real departure is that early. Past 9998, a trip's later days run into year 10000,
// which a wall time's four-digit year can't hold.
const MIN_YEAR = 1000;
const MAX_YEAR = 9998;

function wholeNumber(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  return Number(value);
}

function spacingOf(value: string | null): number {
  const km = wholeNumber(value);
  if (km === null) return SPACING_KM.default;
  const stepped = Math.round(km / SPACING_KM.step) * SPACING_KM.step;
  return Math.min(SPACING_KM.max, Math.max(SPACING_KM.min, stepped));
}

/** Whether `hours` is a day's driving the trip can hold: within `DRIVE_HOURS`, on its step. */
function isDriveHours(hours: number): boolean {
  return (
    hours >= DRIVE_HOURS.min &&
    hours <= DRIVE_HOURS.max &&
    Number.isInteger(hours / DRIVE_HOURS.step)
  );
}

/** The hours `text` stands for, or null when it isn't a day's driving (blank included). */
export function driveHoursOf(text: string): number | null {
  const hours = numberOf(text);
  return isDriveHours(hours) ? hours : null;
}

// An entry that isn't a day's driving is dropped, not the whole list.
function driveOf(value: string | null): number[] {
  if (!value) return [];
  return value
    .split(",")
    .map(driveHoursOf)
    .filter((hours) => hours !== null)
    .slice(0, DRIVE_HOURS.days);
}

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Whether `text` is a time of day as "HH:MM". */
export const isClockTime = (text: string) => CLOCK_TIME.test(text);

// An entry that isn't a time of day reads as the departure's, keeping the later days' places.
function leaveOf(value: string | null): (string | null)[] {
  if (!value) return [];
  return value
    .split(",")
    .map((entry) => (isClockTime(entry) ? entry : null))
    .slice(0, LEAVE_DAYS);
}

/** The leaving times as written, trailing blanks dropped. One equal to the departure's time
 * stays: it was set apart from the departure, so it keeps its time when the departure moves. */
function leaveParam(settings: Pick<TripSettings, "leaveAt">): string {
  const entries = [...settings.leaveAt];
  while (entries.length > 0 && entries.at(-1) === null) entries.pop();
  return entries.map((entry) => entry ?? "").join(",");
}

export function parseTrip(params: Params): TripSettings {
  const depart = params.get("depart");
  return {
    from: parsePlace(params.get("from")),
    vias: params
      .getAll("via")
      .map(parsePlace)
      .filter((via) => via !== null)
      .slice(0, MAX_VIAS),
    to: parsePlace(params.get("to")),
    timed: depart !== UNTIMED,
    depart: depart !== null && departureInstant(depart) !== null ? depart : null,
    spacing: spacingOf(params.get("spacing")),
    route: wholeNumber(params.get("route")) ?? 0,
    drive: driveOf(params.get("drive")),
    nights: params
      .getAll("night")
      .map(parseNight)
      .filter((night) => night !== null)
      .slice(0, DRIVE_HOURS.days),
    leaveAt: leaveOf(params.get("leave")),
  };
}

/** The settings a trip query (as `tripQuery` writes it) holds. */
export const tripSettings = (query: string) => parseTrip(new URLSearchParams(query));

/** The query string for the settings, without the leading "?"; defaults are left out. */
export function tripQuery(settings: TripSettings): string {
  const params = new URLSearchParams();
  if (settings.from) params.set("from", placeParam(settings.from));
  for (const via of settings.vias) params.append("via", placeParam(via));
  if (settings.to) params.set("to", placeParam(settings.to));
  if (!settings.timed) params.set("depart", UNTIMED);
  else if (settings.depart) params.set("depart", settings.depart);
  if (settings.spacing !== SPACING_KM.default) params.set("spacing", String(settings.spacing));
  if (settings.route > 0) params.set("route", String(settings.route));
  if (settings.drive.length > 0) params.set("drive", settings.drive.join(","));
  for (const night of settings.nights) params.append("night", nightParam(night));
  const leave = leaveParam(settings);
  if (leave) params.set("leave", leave);
  return params.toString();
}

/** A moment as local wall time to the minute, e.g. "2026-12-19T10:00". */
export function wallTime(moment: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${localDay(moment)}T${two(moment.getHours())}:${two(moment.getMinutes())}`;
}

/** The next full hour after `now`, as local wall time, e.g. "2026-12-19T10:00". A wall time in
 * the hour the clocks go back over reads as its first pass, so during that pass the next hour
 * that reads as still ahead is the one after (03:00, not a 02:00 already gone). */
export function nextFullHour(now: Date): string {
  let hour = nextHourStart(now);
  let text = wallTime(new Date(hour));
  while ((departureInstant(text) ?? hour) <= now.getTime()) {
    hour += HOUR_MS;
    text = wallTime(new Date(hour));
  }
  return text;
}

/** The instant a local wall time stands for where the viewer is, or null when it isn't one: a
 * date that doesn't exist (31 February), a part out of range (24:00) or a year before 1000 or
 * after 9998 is refused, as Date would roll it over or misread it. A time in the hour the clocks
 * skip stands, moved on by that hour, as Date does. */
export function departureInstant(depart: string): number | null {
  const parts = DEPART.exec(depart)?.slice(1).map(Number);
  if (!parts) return null;
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0] = parts;
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  const daysInMonth = new Date(year, month, 0).getDate();
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) return null;
  if (hour > 23 || minute > 59) return null;
  return new Date(year, month - 1, day, hour, minute).getTime();
}

/** The departures a typed time is taken from, as local wall times: the hours the forecast holds,
 * from the start of its first UTC day, so a trip already under way can be entered, to its last. */
export interface DepartureWindow {
  min: string;
  max: string;
}

export function departureWindow(now: Date): DepartureWindow {
  return {
    min: wallTime(new Date(firstForecastHour(now.getTime()))),
    max: wallTime(new Date(lastForecastHour(now.getTime()))),
  };
}

/** Whether `depart` is a time within `window`. Wall times are fixed width, so their text order
 * is their time order. */
export function departureInWindow(
  depart: string | null,
  window: DepartureWindow,
): depart is string {
  return (
    depart !== null &&
    departureInstant(depart) !== null &&
    depart >= window.min &&
    depart <= window.max
  );
}

/** Whether any place is named, so there is a trip to show or keep. */
export function holdsTrip(places: Pick<TripSettings, "from" | "vias" | "to">): boolean {
  return places.from !== null || places.vias.length > 0 || places.to !== null;
}

/** The points a route is searched through, or null until both a start and a destination are set. */
export function routePoints({ from, vias, to }: Pick<TripSettings, "from" | "vias" | "to">) {
  return from && to ? [from, ...vias, to] : null;
}

/** A kept trip's query as it should come back at `now`: a departure the departure field wouldn't
 * take (before the forecast's first hour, past its last) is dropped, so the trip leaves at the
 * next full hour instead of showing no forecast anywhere; one under way since that first hour
 * stays. */
export function restoredQuery(query: string, now: number): string {
  const settings = parseTrip(new URLSearchParams(query));
  const kept = departureInWindow(settings.depart, departureWindow(new Date(now)));
  return tripQuery(settings.depart === null || kept ? settings : { ...settings, depart: null });
}
