// What the route view's browser tests share: its texts, a shared trip and ways to find its parts.
import type { Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect } from "./csp";

export const trip = messages.trip;

export const sharedTrip =
  "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333";

export async function choose(page: Page, field: string, query: string, label: string) {
  await page.getByRole("searchbox", { name: field }).fill(query);
  await page.getByRole("button", { name: label }).click();
}

/** The line the settings fold into once the routes are found. */
export const summaryLine = (page: Page) =>
  page.getByRole("main").getByText(/ · a town every \d+ km$/);

/** Breaks as this browser keeps them, set before the page loads. */
export async function keepBreaks(
  page: Page,
  breaks: { on: boolean; everyHours: number; minutes: number },
) {
  await page.addInitScript(
    (kept) => localStorage.setItem("trip-breaks", kept),
    JSON.stringify(breaks),
  );
}

/** Opens the settings folded once the routes are found, answering their region. */
export async function openSettings(page: Page) {
  await page.getByRole("button", { name: trip.editTrip }).click();
  return page.getByRole("region", { name: trip.settings });
}

export const saveDialog = (page: Page) => page.getByRole("dialog", { name: trip.saveListTitle });

export const routeCards = (page: Page) =>
  page.getByRole("list", { name: trip.routes, exact: true }).getByRole("button");

export const stopsRegion = (page: Page) => page.getByRole("region", { name: trip.stops });

/** A tab of the route view: Days, Graphs, Map or Compare. */
export const viewTab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

/** The line under the tabs telling what still loads or failed. */
export const routeStatus = (page: Page) => page.getByRole("status", { name: trip.routeStatus });

/** Every row of every day, a night's stop counted again as the next day's first (not the
 * links to places to stay under a night, nor the cards of a row's coming days). */
export const stops = (page: Page) =>
  stopsRegion(page)
    .getByRole("list", { name: /^(Along the way|Day \d+ stops)$/ })
    .locator(":scope > li");

/** A stop row's moon, which chooses its night; every row also holds its town's button. */
export const moon = /^Spend a night at /;

/** The sections of a trip of more than one day; one day has none. */
export const daySections = (page: Page) => stopsRegion(page).getByRole("region");

/** The fixture places a route request passes, told by their rounded latitude and longitude. */
const PLACES: Record<string, string> = {
  "46,16": "Zagreb",
  "39,-9": "Lisbon",
  "60,11": "Oslo",
  "46,5": "Lyon",
  "45,9": "Milan",
  "48,16": "Vienna",
  "48,12": "Munich",
  "47,7": "Bern",
};

export const pointNames = (points: { latitude: number; longitude: number }[]) =>
  points.map(
    ({ latitude, longitude }) => PLACES[`${Math.round(latitude)},${Math.round(longitude)}`] ?? "?",
  );

export async function saveRoute(page: Page) {
  await page.getByRole("button", { name: trip.saveList }).click();
  await expect(saveDialog(page).getByLabel(trip.saveRouteName)).toHaveValue("Zagreb → Lisbon");
  // Accounts are off in e2e, so the list is kept in this browser.
  await expect(saveDialog(page).getByText(messages.savedLists.keptInBrowser)).toBeVisible();
  await saveDialog(page).getByRole("button", { name: trip.saveRoute }).click();
  await expect(saveDialog(page).getByText("Saved Zagreb → Lisbon")).toBeVisible();
}

export const nightLine = (page: Page, day: number) =>
  daySections(page)
    .nth(day)
    .getByText(/^Night in /);
