import { isRecord } from "@/shared/json";
import type { City, DayForecast, HourForecast, TimedWeather } from "@/weather/types";

/** Open-Meteo's longest forecast. A city's is fetched whole, so changing how many days are
 * shown never fetches again; a route asks only for its trip's hours. */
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

export function forecastUrl(city: Pick<City, "latitude" | "longitude">): string {
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    hourly: Object.values(HOURLY).join(","),
    forecast_days: String(MAX_FORECAST_DAYS),
    timezone: "auto",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

export function searchUrl(query: string): string {
  const params = new URLSearchParams({ name: query, count: "8", language: "en", format: "json" });
  return `https://geocoding-api.open-meteo.com/v1/search?${params}`;
}

const numberAt = (series: unknown, index: number): number | null => {
  const value = Array.isArray(series) ? series[index] : null;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

/** The forecast's days, or null when the response is not a forecast. Hours without a
 * temperature or weather code, which the far end of the forecast can have, are left out. */
export function parseForecast(json: unknown): DayForecast[] | null {
  const hourly = isRecord(json) ? json.hourly : null;
  if (!isRecord(hourly) || !Array.isArray(hourly.time)) return null;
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
      precipitationProbability: rounded("precipitationProbability"),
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
  return [...days].map(([date, hours]) => {
    const sorted = hours.toSorted((a, b) => a.hour - b.hour);
    return {
      date,
      hours: sorted,
      periods: sorted.filter((hour) => (PERIOD_HOURS as readonly number[]).includes(hour.hour)),
    };
  });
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

const ROUTE_HOURLY = [
  "temperature_2m",
  "weather_code",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
] as const;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** A stretch of time, from one instant to another, in epoch milliseconds. */
export interface Span {
  from: number;
  to: number;
}

/** The start of the hour nearest an instant, which is the forecast hour that stands for it. */
export const nearestHour = (instant: number) => Math.round(instant / HOUR_MS) * HOUR_MS;

const dayStart = (instant: number) => Math.floor(instant / DAY_MS) * DAY_MS;

/**
 * The whole UTC days a trip's forecast is asked for, as their first and last hour: from the
 * departure's day to the last arrival's, within the forecast's range, which Open-Meteo refuses
 * to go beyond. Whole days so a departure moved within them asks nothing new; only the trip's
 * days, as each place's weight counts against the viewer's free limit.
 */
export function forecastDays(trip: Span, now: number): Span {
  const first = dayStart(now);
  const last = first + MAX_FORECAST_DAYS * DAY_MS - HOUR_MS;
  const clamp = (instant: number) => Math.min(last, Math.max(first, instant));
  return {
    from: clamp(dayStart(trip.from)),
    to: clamp(dayStart(nearestHour(trip.to)) + DAY_MS - HOUR_MS),
  };
}

/** "2026-12-19", the UTC day as Open-Meteo reads a date. */
const utcDate = (instant: number) => new Date(instant).toISOString().slice(0, 10);

/** Places per request: more make an address too long for some servers and proxies. */
export const ROUTE_BATCH = 100;

/** One request for the hourly forecast at up to `ROUTE_BATCH` places over `days`, timed in UTC
 * so every place's hours line up with instants along a trip. */
export function routeForecastUrl(
  places: Pick<City, "latitude" | "longitude">[],
  days: Span,
): string {
  const params = new URLSearchParams({
    latitude: places.map((place) => place.latitude.toFixed(4)).join(","),
    longitude: places.map((place) => place.longitude.toFixed(4)).join(","),
    hourly: ROUTE_HOURLY.join(","),
    start_date: utcDate(days.from),
    end_date: utcDate(days.to),
    timezone: "UTC",
    timeformat: "unixtime",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

function timedHours(location: unknown): TimedWeather[] | null {
  const hourly = isRecord(location) ? location.hourly : null;
  if (!isRecord(hourly) || !Array.isArray(hourly.time)) return null;
  return hourly.time.flatMap((time: unknown, index): TimedWeather[] => {
    const value = (field: (typeof ROUTE_HOURLY)[number]) => numberAt(hourly[field], index);
    const temperature = value("temperature_2m");
    const code = value("weather_code");
    if (typeof time !== "number" || temperature === null || code === null) return [];
    return [
      {
        time: time * 1000,
        temperature: Math.round(temperature),
        code,
        precipitation: value("precipitation") ?? 0,
        precipitationProbability: Math.round(value("precipitation_probability") ?? 0),
        windSpeed: Math.round(value("wind_speed_10m") ?? 0),
      },
    ];
  });
}

/** Each place's hours, in the order asked, or null when the answer doesn't hold `count` places.
 * Open-Meteo answers one place as an object and several as a list. */
export function parseRouteForecast(json: unknown, count: number): TimedWeather[][] | null {
  const locations = Array.isArray(json) ? json : [json];
  if (locations.length !== count) return null;
  const hours = locations.map(timedHours);
  return hours.every((entry) => entry !== null) ? hours : null;
}

/** Names one route forecast, its places and days, for sharing and caching it. */
export function routeForecastKey(places: Pick<City, "latitude" | "longitude">[], days: Span) {
  const spots = places.map((place) => `${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`);
  return `${utcDate(days.from)}/${utcDate(days.to)}/${spots.join(";")}`;
}
