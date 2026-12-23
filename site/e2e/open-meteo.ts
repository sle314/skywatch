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

const FORECASTS: Record<string, string> = {
  [lisbon.latitude.toFixed(4)]: "forecast-lisbon",
  [oslo.latitude.toFixed(4)]: "forecast-oslo",
};

const FIRST_HOUR = Date.parse("2026-12-19T00:00:00Z") / 1000;
const HOURS = 4 * 24;

/** The hours Open-Meteo gives no chance of rain for, as it does for about the forecast's last
 * day: here the last six. */
const NO_CHANCE_FROM = HOURS - 6;

/** One place's hours for the route forecast, like the fixtures four days from 2026-12-19 (UTC):
 * clear for two days, then rain. The same four days whatever range is asked. */
function routeForecast() {
  const hours = Array.from({ length: HOURS }, (_, hour) => hour);
  const wet = (hour: number) => hour >= 48;
  return {
    hourly: {
      time: hours.map((hour) => FIRST_HOUR + hour * 3600),
      temperature_2m: hours.map((hour) => (wet(hour) ? 8.2 : 12.6)),
      weather_code: hours.map((hour) => (wet(hour) ? 63 : 0)),
      precipitation: hours.map((hour) => (wet(hour) ? 2.4 : 0)),
      precipitation_probability: hours.map((hour) =>
        hour >= NO_CHANCE_FROM ? null : wet(hour) ? 85 : 5,
      ),
      wind_speed_10m: hours.map(() => 14),
      wind_gusts_10m: hours.map(() => 30),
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
 * places shown together in one request. Heights come from `route-heights`, or fail with
 * `failElevation`. Answers how many forecast and elevation requests it has served. */
export async function fakeOpenMeteo(
  page: Page,
  { failForecasts = false, failElevation = false, anyForecast = null as string | null } = {},
) {
  const calls = { forecasts: 0, elevations: 0 };
  await page.clock.setFixedTime(new Date("2026-12-19T08:00:00Z"));
  await page.route("https://*.open-meteo.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/forecast") calls.forecasts++;
    if (url.pathname === "/v1/forecast" && url.searchParams.get("timeformat") === "unixtime") {
      const count = (url.searchParams.get("latitude") ?? "").split(",").length;
      const places = Array.from({ length: count }, routeForecast);
      return route.fulfill({ json: count === 1 ? places[0] : places });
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
      const name = query.startsWith("lis")
        ? "search-lisbon"
        : query.startsWith("zag")
          ? "search-zagreb"
          : "search-oslo";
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
