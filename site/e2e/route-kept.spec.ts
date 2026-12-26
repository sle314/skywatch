import type { Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import {
  choose,
  moon,
  openSettings,
  routeCards,
  sharedTrip,
  stops,
  summaryLine,
  trip,
} from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

const tripKept = (page: Page) => page.evaluate(() => localStorage.getItem("weather-trip"));

test("keeps the trip when switching views and between visits", async ({ page }) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  const address = page.url();

  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.getByRole("link", { name: messages.views.route }).click();
  await expect(page).toHaveURL(address);
  await expect(routeCards(page)).toHaveCount(2);
  await expect(stops(page)).toHaveCount(55);
  // The session's answers are used again, so no route is searched twice.
  expect(calls.routes).toBe(1);

  // A full load empties those answers: the address's places are searched again, as a link's are.
  await page.reload();
  await expect(stops(page)).toHaveCount(55);
  expect(calls.routes).toBe(2);
  // A kept trip coming back without them waits for Find routes, its places in the fields.
  await page.goto("/");
  await expect(page.getByRole("main").getByText("Zagreb, Croatia")).toBeVisible();
  await expect(page.getByRole("main").getByText("Lisbon, Portugal")).toBeVisible();
  await expect(page.getByText(trip.notSearched)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(calls.routes).toBe(2);
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(address);
  await expect(stops(page)).toHaveCount(55);
  await expect(summaryLine(page)).toBeVisible();
  expect(calls.routes).toBe(3);
});

test("keeps the trip when the Route link is clicked on it", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  const address = page.url();

  await page.getByRole("link", { name: messages.views.route }).click();
  await expect(page).toHaveURL(address);
  await expect(summaryLine(page)).toContainText("Zagreb → Lisbon");
  await expect(routeCards(page)).toHaveCount(2);
  await expect(stops(page)).toHaveCount(55);
});

test("keeps each tab's own trip when switching views", async ({ page, context }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);

  const other = await context.newPage();
  await fakeOpenMeteo(other);
  await fakeRouteApi(other);
  await other.goto(`${sharedTrip}&spacing=200`);
  await expect(summaryLine(other)).toContainText("a town every 200 km");

  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.getByRole("link", { name: messages.views.route }).click();
  await expect(page).toHaveURL(/from=Zagreb/);
  await expect(page).not.toHaveURL(/spacing=200/);
  await expect(summaryLine(page)).toContainText("a town every 50 km");
});

test("keeps a shared link just opened over an older trip", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  await page.goto(`${sharedTrip}&spacing=200`);
  await expect(summaryLine(page)).toContainText("a town every 200 km");

  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.getByRole("link", { name: messages.views.route }).click();
  await expect(page).toHaveURL(/spacing=200/);
  await expect(summaryLine(page)).toContainText("a town every 200 km");
});

test("starts over with New trip", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  expect(await tripKept(page)).toContain("from=Zagreb");

  await openSettings(page);
  await page.getByRole("button", { name: trip.newTrip }).click();
  await expect(page).toHaveURL(/\/$/);
  // New trip goes away with the trip, so focus goes to the Start search.
  await expect(page.getByRole("searchbox", { name: trip.startSearch })).toBeFocused();
  await expect(summaryLine(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: trip.editTrip })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: trip.startSearch })).toHaveValue("");
  await expect(page.getByRole("searchbox", { name: trip.endSearch })).toHaveValue("");
  await expect(routeCards(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: trip.newTrip })).toHaveCount(0);
  expect(await tripKept(page)).toBeNull();
});

test("keeps the trip in this browser only when nobody is signed in", async ({ page }) => {
  // Server Actions are POSTs carrying this header; signed out, the trip must never reach one.
  const actionCalls: string[] = [];
  page.on("request", (request) => {
    if (request.headers()["next-action"]) actionCalls.push(request.url());
  });
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);

  const settings = await openSettings(page);
  await settings.getByRole("button", { name: trip.addDriveDay }).click();
  await expect(page).toHaveURL(/drive=8(&|$)/);
  await stops(page).nth(20).getByRole("button", { name: moon }).click();
  await expect(page).toHaveURL(/night=/);
  expect(await tripKept(page)).toContain("night=");
  await page.getByRole("button", { name: trip.newTrip }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await tripKept(page)).toBeNull();
  // Past the second a signed-in change waits before it is sent.
  await page.waitForTimeout(1500);
  expect(actionCalls).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("weather-trip-account"))).toBeNull();
});

test("brings a kept trip back on the start page without losing a failed sign-in's error", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  await expect.poll(() => tripKept(page)).toContain("depart=2026-12-20T12%3A00");

  await page.goto("/?signInFailed=1&error=access_denied");
  // The kept trip shows before its address is written, so only the written address proves the
  // error stayed. A new page holds no routes: the places wait, and only the departure is written.
  await expect(page).toHaveURL(/\/\?depart=2026-12-20T12%3A00&signInFailed=1&error=access_denied$/);
});

test("keeps places picked but not searched when the route page is dropped from memory", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto("/");
  await choose(page, trip.endSearch, "Lisbon", "Choose Lisbon, Portugal");
  // Client navigations through three other pages, so Next drops the route page.
  await page.getByRole("link", { name: messages.views.city }).click();
  await expect(page).toHaveURL(/\/city/);
  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.getByRole("link", { name: messages.site.privacy }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(
    page.getByRole("searchbox", { name: trip.startSearch, includeHidden: true }),
  ).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("weather-trip-places"))).toContain(
    "Lisbon",
  );
  await page.goBack();
  await page.getByRole("link", { name: messages.views.route }).click();
  await expect(page.getByRole("main").getByText("Lisbon, Portugal")).toBeVisible();
  await choose(page, trip.startSearch, "Zagreb", "Choose Zagreb, Croatia");
  await expect(page.getByRole("button", { name: trip.find })).toBeEnabled();
  expect(calls.routes).toBe(0);

  await page.getByRole("button", { name: trip.newTrip }).click();
  await expect(page.getByRole("main").getByText("Lisbon, Portugal")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("weather-trip-places"))).toBeNull();
});
