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
  [String(lisbon.latitude)]: "forecast-lisbon",
  [String(oslo.latitude)]: "forecast-oslo",
};

/** Serves Open-Meteo from fixtures, which start on 2026-12-19, and pins the clock to that
 * morning. Tests never reach the real service. */
export async function fakeOpenMeteo(page: Page, { failForecasts = false } = {}) {
  await page.clock.setFixedTime(new Date("2026-12-19T09:00:00"));
  await page.route("https://*.open-meteo.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/forecast") {
      const name = FORECASTS[url.searchParams.get("latitude") ?? ""];
      if (failForecasts || !name) return route.fulfill({ status: 500, body: "{}" });
      return route.fulfill({ contentType: "application/json", body: fixture(name) });
    }
    if (url.pathname === "/v1/search") {
      const query = (url.searchParams.get("name") ?? "").toLowerCase();
      const name = query.startsWith("lis") ? "search-lisbon" : "search-oslo";
      return route.fulfill({ contentType: "application/json", body: fixture(name) });
    }
    return route.abort();
  });
}

/** Starts the page with these cities already saved in the browser. */
export async function withCities(page: Page, cities: object[]) {
  await page.addInitScript((saved) => {
    if (!localStorage.getItem("weather-cities")) {
      localStorage.setItem("weather-cities", saved);
    }
  }, JSON.stringify(cities));
}
