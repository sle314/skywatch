import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8");

export const lisbon = {
  id: "38.71667--9.13333",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.71667,
  longitude: -9.13333,
};
export const oslo = {
  id: "59.91273-10.74609",
  name: "Oslo",
  country: "Norway",
  latitude: 59.91273,
  longitude: 10.74609,
};

/** A day ahead of Zagreb from 11:00 there; its fixture starts on its own 2026-12-20. */
export const auckland = {
  id: "-36.84853-174.76349",
  name: "Auckland",
  country: "New Zealand",
  latitude: -36.84853,
  longitude: 174.76349,
};

/** The geocoding answer by what a search starts with; Oslo for anything else. */
const SEARCHES: [prefix: string, fixture: string][] = [
  ["lis", "search-lisbon"],
  ["auc", "search-auckland"],
  ["zag", "search-zagreb"],
  ["lyo", "search-lyon"],
  ["mil", "search-milan"],
  ["vie", "search-vienna"],
  ["mun", "search-munich"],
  ["ber", "search-bern"],
  // Off the fake route's middle by about 25 km, and on one of its points.
  ["cun", "search-cuneo"],
  ["nar", "search-narbonne"],
];

const FORECASTS: Record<string, string> = {
  [lisbon.latitude.toFixed(4)]: "forecast-lisbon",
  [oslo.latitude.toFixed(4)]: "forecast-oslo",
  [auckland.latitude.toFixed(4)]: "forecast-auckland",
};

const FIRST_HOUR = Date.parse("2026-12-19T00:00:00Z") / 1000;
const HOURS = 4 * 24;

/** The hours Open-Meteo gives no chance of rain for, as it does for about the forecast's last
 * day: here the last six. */
const NO_CHANCE_FROM = HOURS - 6;

/** The weather at one hour of the route forecast. */
export interface RouteHour {
  temperature: number;
  code: number;
  precipitation: number;
  chance: number;
  /** 30 km/h when not given. */
  gusts?: number;
}

/** Clear for two days from 2026-12-19 (UTC), then rain; `hour` counts from its first hour. */
const clearThenRain = (hour: number): RouteHour =>
  hour >= 48
    ? { temperature: 8.2, code: 63, precipitation: 2.4, chance: 85 }
    : { temperature: 12.6, code: 0, precipitation: 0, chance: 5 };

/** Portugal's spots on the fake route, which keep Lisbon's clock, an hour behind the rest. */
const zoneAt = (longitude: number) => (longitude < -6.9 ? "Europe/Lisbon" : "Europe/Zagreb");

/** One place's hours for the route forecast, four days from 2026-12-19 (UTC) as the fixtures,
 * each hour's weather from `weather`, and its zone. The same four days whatever range is asked. */
function routeForecast(weather: (hour: number) => RouteHour, longitude: number) {
  const hours = Array.from({ length: HOURS }, (_, hour) => weather(hour));
  return {
    timezone: zoneAt(longitude),
    hourly: {
      time: hours.map((_, hour) => FIRST_HOUR + hour * 3600),
      temperature_2m: hours.map((hour) => hour.temperature),
      weather_code: hours.map((hour) => hour.code),
      precipitation: hours.map((hour) => hour.precipitation),
      precipitation_probability: hours.map((hour, index) =>
        index >= NO_CHANCE_FROM ? null : hour.chance,
      ),
      wind_speed_10m: hours.map(() => 14),
      wind_gusts_10m: hours.map((hour) => hour.gusts ?? 30),
      relative_humidity_2m: hours.map(() => 80),
    },
  };
}

/** The fake route's heights by spot ("45.8144,15.9780"), with a 1,370 m pass on route 0. */
const ROUTE_HEIGHTS: Record<string, number> = JSON.parse(fixture("route-heights"));

/** The Elevation API's answer for the spots a request names; 100 m where no height is known. */
function elevations(url: URL) {
  const latitudes = (url.searchParams.get("latitude") ?? "").split(",");
  const longitudes = (url.searchParams.get("longitude") ?? "").split(",");
  return {
    elevation: latitudes.map(
      (latitude, index) => ROUTE_HEIGHTS[`${latitude},${longitudes[index]}`] ?? 100,
    ),
  };
}

/** Serves Open-Meteo from fixtures, which start on 2026-12-19, and pins the clock to 09:00
 * that morning in Zagreb. An instant, not a local time: the runner's time zone differs (UTC
 * in CI). Tests never reach the real service. A place with no fixture of its own gets the
 * `anyForecast` fixture when one is named, else its whole request fails, as the app asks for
 * places shown together in one request; `routeWeather` gives the route forecast's hours, the
 * same at every place. Heights come from `route-heights`, or fail with `failElevation`. Answers
 * how many forecast and elevation requests it has served, and the route forecast's URLs. */
export async function fakeOpenMeteo(
  page: Page,
  {
    failForecasts = false,
    failElevation = false,
    anyForecast = null as string | null,
    routeWeather = clearThenRain as (hour: number) => RouteHour,
  } = {},
) {
  const calls = { forecasts: 0, elevations: 0, routeForecasts: [] as URL[] };
  await page.clock.setFixedTime(new Date("2026-12-19T08:00:00Z"));
  await page.route("https://*.open-meteo.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/forecast") calls.forecasts++;
    if (url.pathname === "/v1/forecast" && url.searchParams.get("timeformat") === "unixtime") {
      calls.routeForecasts.push(url);
      const longitudes = (url.searchParams.get("longitude") ?? "").split(",").map(Number);
      const places = longitudes.map((longitude) => routeForecast(routeWeather, longitude));
      return route.fulfill({ json: places.length === 1 ? places[0] : places });
    }
    if (url.pathname === "/v1/forecast") {
      const latitudes = (url.searchParams.get("latitude") ?? "").split(",");
      const names = latitudes.map((latitude) => FORECASTS[latitude] ?? anyForecast);
      if (failForecasts || !names.every((name) => name !== null)) {
        return route.fulfill({ status: 500, body: "{}" });
      }
      const bodies = names.map(fixture);
      const body = bodies.length === 1 ? bodies[0] : `[${bodies.join(",")}]`;
      return route.fulfill({ contentType: "application/json", body });
    }
    if (url.pathname === "/v1/elevation") {
      calls.elevations++;
      return failElevation
        ? route.fulfill({ status: 500, body: "{}" })
        : route.fulfill({ json: elevations(url) });
    }
    if (url.pathname === "/v1/search") {
      const query = (url.searchParams.get("name") ?? "").toLowerCase();
      const name = SEARCHES.find(([prefix]) => query.startsWith(prefix))?.[1] ?? "search-oslo";
      return route.fulfill({ contentType: "application/json", body: fixture(name) });
    }
    return route.abort();
  });
  return calls;
}

/** Starts the page with these cities already saved in the browser. */
export async function withCities(page: Page, cities: object[]) {
  await page.addInitScript((saved) => {
    if (!localStorage.getItem("weather-cities")) {
      localStorage.setItem("weather-cities", saved);
    }
  }, JSON.stringify(cities));
}
