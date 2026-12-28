import { DAY_MS, HOUR_MS } from "@/shared/clock";
import { isRecord } from "@/shared/json";
import type {
  CardForecast,
  CardHour,
  City,
  HourForecast,
  PlaceForecast,
  TimedWeather,
} from "@/weather/types";

/** Open-Meteo's longest forecast. A city's is fetched whole, so changing how many days are
 * shown never fetches again; a route asks only around its trip's days (`wholeLocalDates`). */
export const MAX_FORECAST_DAYS = 16;
export const MIN_SEARCH_LENGTH = 2;

/** The hours shown as a day's five periods: morning, midday, afternoon, evening and night. */
export const PERIOD_HOURS = [6, 10, 14, 18, 22] as const;

const HOURLY = {
  temperature: "temperature_2m",
  feelsLike: "apparent_temperature",
  dewPoint: "dew_point_2m",
  code: "weather_code",
  humidity: "relative_humidity_2m",
  precipitationProbability: "precipitation_probability",
  precipitation: "precipitation",
  windSpeed: "wind_speed_10m",
  windGusts: "wind_gusts_10m",
  windDirection: "wind_direction_10m",
  pressure: "surface_pressure",
  cloudCover: "cloud_cover",
  visibility: "visibility",
  uvIndex: "uv_index",
} as const satisfies Record<Exclude<keyof HourForecast, "hour">, string>;

type Field = keyof typeof HOURLY;

/** Degrees to 4 decimals, about 11 m: finer than the forecast grid, and it keeps a request for
 * `ROUTE_PLACES_PER_REQUEST` places a short address. */
const coordinate = (degrees: number) => degrees.toFixed(4);

/** Names a place's spot, as asked for, for sharing and caching its forecast. */
export const placeKey = (place: Pick<City, "latitude" | "longitude">) =>
  `${coordinate(place.latitude)},${coordinate(place.longitude)}`;

const coordinateParams = (places: Pick<City, "latitude" | "longitude">[]) => ({
  latitude: places.map((place) => coordinate(place.latitude)).join(","),
  longitude: places.map((place) => coordinate(place.longitude)).join(","),
});

/** One request for the whole forecast at up to `FORECAST_PLACES_PER_REQUEST` places, each in
 * its own time zone. */
export function forecastUrl(places: Pick<City, "latitude" | "longitude">[]): string {
  const params = new URLSearchParams({
    ...coordinateParams(places),
    hourly: Object.values(HOURLY).join(","),
    forecast_days: String(MAX_FORECAST_DAYS),
    timezone: "auto",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

/** The variables a day card shows, which `CardHour` is made of: 7, under the 10 past which
 * Open-Meteo counts a place as more than one call. */
export const CARD_FIELDS = [
  "temperature",
  "code",
  "precipitationProbability",
  "precipitation",
  "windSpeed",
  "windGusts",
  "humidity",
] as const satisfies (keyof HourForecast)[];

export const CARD_HOURLY = CARD_FIELDS.map((field) => HOURLY[field]);

/** The local dates, first and last, a card request asks. */
export interface CardDates {
  from: string;
  to: string;
}

/** One request for what day cards show at up to `FORECAST_PLACES_PER_REQUEST` places over
 * `dates`, read as each place's own dates. */
export function cardForecastUrl(
  places: Pick<City, "latitude" | "longitude">[],
  dates: CardDates,
): string {
  const params = new URLSearchParams({
    ...coordinateParams(places),
    hourly: CARD_HOURLY.join(","),
    start_date: dates.from,
    end_date: dates.to,
    timezone: "auto",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

const cardHour = (hour: HourForecast): CardHour => ({
  hour: hour.hour,
  temperature: hour.temperature,
  code: hour.code,
  precipitationProbability: hour.precipitationProbability,
  windSpeed: hour.windSpeed,
  windGusts: hour.windGusts,
  humidity: hour.humidity,
});

/** A forecast parsed from a card request, keeping only the fields it asked (the rest parse as
 * zeros, which must never be read) and only from the place's own today on: a place ahead of the
 * viewer's calendar was asked from its yesterday. */
export function cardForecast(forecast: PlaceForecast, now: number): CardForecast {
  const offset = forecast.utcOffsetSeconds;
  const today = offset === null ? "" : utcDate(now + offset * 1000);
  return {
    days: forecast.days
      .filter((day) => day.date >= today)
      .map((day) => ({
        date: day.date,
        periods: day.periods.map(cardHour),
        hours: day.hours.map(cardHour),
      })),
  };
}

export function searchUrl(query: string): string {
  const params = new URLSearchParams({ name: query, count: "8", language: "en", format: "json" });
  return `https://geocoding-api.open-meteo.com/v1/search?${params}`;
}

const numberAt = (series: unknown, index: number): number | null => {
  const value = Array.isArray(series) ? series[index] : null;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

const roundedOrNull = (value: number | null) => (value === null ? null : Math.round(value));

/** A time zone name the browser can format with, else null. */
function knownTimeZone(value: unknown): string | null {
  if (typeof value !== "string" || value === "") return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

/** The forecast's days, offset and time zone, or null when the response is not a forecast. Hours without a
 * temperature or weather code, which the far end of the forecast can have, are left out. */
export function parseForecast(json: unknown): PlaceForecast | null {
  if (!isRecord(json)) return null;
  const hourly = json.hourly;
  if (!isRecord(hourly) || !Array.isArray(hourly.time)) return null;
  const offset = json.utc_offset_seconds;
  const days = new Map<string, HourForecast[]>();
  hourly.time.forEach((time: unknown, index) => {
    if (typeof time !== "string") return;
    const value = (field: Field) => numberAt(hourly[HOURLY[field]], index);
    const temperature = value("temperature");
    const code = value("code");
    if (temperature === null || code === null) return;
    // Local time without an offset, e.g. "2026-12-19T06:00", so it is read as text.
    const [date = "", clock = ""] = time.split("T");
    const rounded = (field: Field) => Math.round(value(field) ?? 0);
    const hours = days.get(date) ?? [];
    hours.push({
      hour: Number.parseInt(clock.slice(0, 2), 10),
      temperature: Math.round(temperature),
      feelsLike: rounded("feelsLike"),
      dewPoint: rounded("dewPoint"),
      code,
      humidity: rounded("humidity"),
      precipitationProbability: roundedOrNull(value("precipitationProbability")),
      precipitation: value("precipitation") ?? 0,
      windSpeed: rounded("windSpeed"),
      windGusts: rounded("windGusts"),
      windDirection: value("windDirection") ?? 0,
      pressure: rounded("pressure"),
      cloudCover: rounded("cloudCover"),
      visibility: Math.round((value("visibility") ?? 0) / 1000),
      uvIndex: value("uvIndex") ?? 0,
    });
    days.set(date, hours);
  });
  return {
    utcOffsetSeconds: typeof offset === "number" && Number.isFinite(offset) ? offset : null,
    timeZone: knownTimeZone(json.timezone),
    days: [...days].map(([date, hours]) => {
      const sorted = hours.toSorted((a, b) => a.hour - b.hour);
      return {
        date,
        hours: sorted,
        periods: sorted.filter((hour) => (PERIOD_HOURS as readonly number[]).includes(hour.hour)),
      };
    }),
  };
}

/** The places a geocoder response lists; anything malformed is skipped. */
export function parseCitySearch(json: unknown): City[] {
  const results = isRecord(json) && Array.isArray(json.results) ? json.results : [];
  return results.flatMap((result: unknown) => {
    if (!isRecord(result)) return [];
    const { name, country, latitude, longitude } = result;
    if (typeof name !== "string" || typeof latitude !== "number" || typeof longitude !== "number") {
      return [];
    }
    return [
      {
        id: `${latitude}-${longitude}`,
        name,
        country: typeof country === "string" ? country : "",
        latitude,
        longitude,
      },
    ];
  });
}

/** Open-Meteo's Elevation API takes at most this many points a request. */
export const ELEVATION_POINTS_PER_REQUEST = 100;

/** One request for the ground's height at up to `ELEVATION_POINTS_PER_REQUEST` points. */
export function elevationUrl(points: Pick<City, "latitude" | "longitude">[]): string {
  return `https://api.open-meteo.com/v1/elevation?${new URLSearchParams(coordinateParams(points))}`;
}

/** Each point's height in metres, in the order asked, null for one that isn't a finite number;
 * null when the answer doesn't hold an entry for each of `count` points. */
export function parseElevations(json: unknown, count: number): (number | null)[] | null {
  const heights: unknown = isRecord(json) ? json.elevation : null;
  if (!Array.isArray(heights) || heights.length !== count) return null;
  return heights.map((height: unknown) =>
    typeof height === "number" && Number.isFinite(height) ? height : null,
  );
}

// Changing what is asked here changes what a tab keeps across a reload: bump `KEPT_VERSION`.
const ROUTE_HOURLY = [
  "temperature_2m",
  "weather_code",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "relative_humidity_2m",
] as const;

/** A stretch of time, from one instant to another, in epoch milliseconds. */
export interface Span {
  from: number;
  to: number;
}

/** The start of the hour nearest an instant, which is the forecast hour that stands for it. */
export const nearestHour = (instant: number) => Math.round(instant / HOUR_MS) * HOUR_MS;

const dayStart = (instant: number) => Math.floor(instant / DAY_MS) * DAY_MS;

/** The first hour Open-Meteo forecasts from `now`: the start of its UTC day. */
export const firstForecastHour = dayStart;

/** The last hour Open-Meteo forecasts from `now`: the end of its sixteenth UTC day. */
export const lastForecastHour = (now: number) =>
  dayStart(now) + MAX_FORECAST_DAYS * DAY_MS - HOUR_MS;

/**
 * The whole UTC days a trip spans, as their first and last hour: from the departure's day to the
 * last arrival's, within the forecast's range, which Open-Meteo refuses to go beyond. Whole days
 * so a departure moved within them asks nothing new.
 */
export function forecastDays(trip: Span, now: number): Span {
  const first = firstForecastHour(now);
  const last = lastForecastHour(now);
  const clamp = (instant: number) => Math.min(last, Math.max(first, instant));
  return {
    from: clamp(dayStart(trip.from)),
    to: clamp(dayStart(nearestHour(trip.to)) + DAY_MS - HOUR_MS),
  };
}

/** The UTC days a route's forecast is asked over for a trip's `days`: one more either side, so
 * every local date the trip touches is whole wherever its towns are (every zone is within a day of
 * UTC) and the Compare tab's cards on the trip's first and last date hold all their periods. Within
 * the forecast's days, as `forecastDays`: never before today's UTC day, whose hours before it are
 * already past, so a trip leaving today asks nothing the advice on when to leave doesn't hold. No
 * call more up to about a 10-day trip, as Open-Meteo weighs a place by 14-day spans. */
export const wholeLocalDates = (days: Span, now: number) =>
  forecastDays({ from: days.from - DAY_MS, to: days.to + DAY_MS }, now);

/** The start of each UTC day within `days`, whose end is a day's last hour. */
export function utcDays(days: Span): number[] {
  const count = (dayStart(days.to) - dayStart(days.from)) / DAY_MS + 1;
  return Array.from({ length: count }, (_, index) => dayStart(days.from) + index * DAY_MS);
}

/** Every whole UTC day the forecast holds from `now`'s, asked only when departures over all of
 * them are compared. */
export function allForecastDays(now: number): Span {
  return forecastDays({ from: now, to: now + MAX_FORECAST_DAYS * DAY_MS }, now);
}

/** "2026-12-19", the UTC day as Open-Meteo reads a date. */
const utcDate = (instant: number) => new Date(instant).toISOString().slice(0, 10);

/** Places per route forecast request at most: more make an address too long for some servers
 * and proxies. */
export const ROUTE_PLACES_PER_REQUEST = 100;

/** A place's route hours answer about 924 bytes a day with the gusts and humidity (two places
 * over 16 days, 29,570 bytes, measured 2026-12-28), rounded up to 960. */
const ROUTE_PLACE_DAY_BYTES = 960;

/** About 0.47 MB: three requests at a time arrive within the 10-second timeout at about
 * 1.1 Mbit/s, as `FORECAST_PLACES_PER_REQUEST`'s do. */
const ROUTE_REQUEST_BYTES = 470_000;

/** Places per route forecast request over `dates`: 28 over all 16 and the day before, up to
 * `ROUTE_PLACES_PER_REQUEST` over a few. */
export function routePlacesPerRequest(dates: Span): number {
  const fitting = Math.floor(ROUTE_REQUEST_BYTES / (utcDays(dates).length * ROUTE_PLACE_DAY_BYTES));
  return Math.min(ROUTE_PLACES_PER_REQUEST, fitting);
}

/** Places per whole-forecast request. A place's 16 days answer about 27 KB (an e2e fixture's 4
 * days, 6.8 KB unformatted, times 4), so 20 places is about 0.55 MB: three at a time arrive within
 * the 10-second timeout at about 1.3 Mbit/s, where 100 places (2.7 MB) would need 2.2. */
export const FORECAST_PLACES_PER_REQUEST = 20;

/** `places` in groups of `size`, in order. */
export const inRequests = <T>(places: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(places.length / size) }, (_, index) =>
    places.slice(index * size, (index + 1) * size),
  );

/** The answer's locations, in the order asked, or null when it doesn't hold `count` of them.
 * Open-Meteo answers one place as an object and several as a list. */
const locationsOf = (json: unknown, count: number): unknown[] | null => {
  const locations = Array.isArray(json) ? json : [json];
  return locations.length === count ? locations : null;
};

/** Each place's forecast, in the order asked (null for one that isn't a forecast), or null when the
 * answer doesn't hold `count` places. */
export function parseForecasts(json: unknown, count: number): (PlaceForecast | null)[] | null {
  return locationsOf(json, count)?.map((location) => parseForecast(location)) ?? null;
}

/**
 * The dates a route request asks so its hours cover the UTC `days` wherever its places are:
 * asked in each place's own zone, Open-Meteo reads the dates as that zone's, and every zone is
 * within a day of UTC. Never past the forecast's last day, which it refuses.
 */
export function localDatesCovering(days: Span, now: number): Span {
  return { from: days.from - DAY_MS, to: Math.min(days.to + DAY_MS, lastForecastHour(now)) };
}

/** One request for the hourly forecast at up to `routePlacesPerRequest(dates)` places over
 * `dates` (`localDatesCovering`), timed as instants so every place's hours line up along a
 * trip, in each place's own zone so the answer names it. */
export function routeForecastUrl(
  places: Pick<City, "latitude" | "longitude">[],
  dates: Span,
): string {
  const params = new URLSearchParams({
    ...coordinateParams(places),
    hourly: ROUTE_HOURLY.join(","),
    start_date: utcDate(dates.from),
    end_date: utcDate(dates.to),
    timezone: "auto",
    timeformat: "unixtime",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

/** Past the strongest gust ever measured (408 km/h), so a gust beyond it is a bad value. */
const MAX_GUSTS = 410;

const gustsOrNull = (value: number | null) =>
  value === null || value < 0 || value > MAX_GUSTS ? null : Math.round(value);

function timedHours(location: unknown): TimedWeather[] | null {
  const hourly = isRecord(location) ? location.hourly : null;
  if (!isRecord(hourly) || !Array.isArray(hourly.time)) return null;
  return hourly.time.flatMap((time: unknown, index): TimedWeather[] => {
    const value = (field: (typeof ROUTE_HOURLY)[number]) => numberAt(hourly[field], index);
    const temperature = value("temperature_2m");
    const code = value("weather_code");
    // Missing wind or humidity reads as 0, as a city's card does; missing rain, its chance or the
    // gusts stay unknown, as 0 would make a wet or gusty hour look calm.
    if (typeof time !== "number" || temperature === null || code === null) return [];
    return [
      {
        time: time * 1000,
        temperature: Math.round(temperature),
        code,
        precipitation: value("precipitation"),
        precipitationProbability: roundedOrNull(value("precipitation_probability")),
        windSpeed: Math.round(value("wind_speed_10m") ?? 0),
        windGusts: gustsOrNull(value("wind_gusts_10m")),
        humidity: Math.round(value("relative_humidity_2m") ?? 0),
      },
    ];
  });
}

/** One place's hours along a route, with its time zone when the answer names one the browser
 * knows. */
export interface PlaceHours {
  hours: TimedWeather[];
  timeZone: string | null;
}

/** Each place's hours, in the order asked, or null when the answer doesn't hold `count` places. */
export function parseRouteForecast(json: unknown, count: number): PlaceHours[] | null {
  const places = locationsOf(json, count)?.map((location) => {
    const hours = timedHours(location);
    const timeZone = isRecord(location) ? knownTimeZone(location.timezone) : null;
    return hours && { hours, timeZone };
  });
  return places?.every((place) => place !== null) ? places : null;
}

/** Names one route forecast, its places and days, for sharing and caching it. */
export function routeForecastKey(places: Pick<City, "latitude" | "longitude">[], days: Span) {
  return `${utcDate(days.from)}/${utcDate(days.to)}/${places.map(placeKey).join(";")}`;
}
