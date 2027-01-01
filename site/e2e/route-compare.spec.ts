import type { Page } from "@playwright/test";
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import { choose, openSettings, sharedTrip, stops, trip, viewTab } from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

const compare = trip.compare;
const columns = (page: Page) => page.getByRole("region", { name: /^Trip \d: / });

async function quickAdd(page: Page, name: string) {
  await page.getByRole("button", { name: compare.menu }).click();
  await page.getByRole("button", { name, exact: true }).click();
}

test("compares trips side by side, never searching routes after a reload until asked", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);

  await quickAdd(page, compare.quick.nextDay);
  await expect(viewTab(page, trip.tabTrips)).toHaveAttribute("aria-selected", "true");
  await expect(columns(page)).toHaveCount(2);
  // The same places: the next day's trip reuses the routes found.
  await expect.poll(() => calls.routes).toBe(1);
  // Once both are in, one sentence says which is best and why, and its column is starred.
  await expect(
    page.getByText("Trip 1 is best: less bad weather on the way than Trip 2."),
  ).toBeVisible();
  await expect(columns(page).first().getByText(compare.bestOverall)).toBeVisible();
  await expect(columns(page).nth(1).getByText(compare.bestOverall)).toHaveCount(0);

  // The trip shown now passes Oslo, so the next day's trip has places of its own.
  await openSettings(page);
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await page.getByRole("button", { name: trip.find }).click();
  await expect(columns(page)).toHaveCount(2);
  await expect.poll(() => calls.routes).toBe(2);

  // A reload searches the address's trip, as a link's, and the other waits for the button.
  await page.reload();
  await viewTab(page, trip.tabTrips).click();
  await expect(page.getByText(compare.notSearched)).toBeVisible();
  const findAll = page.getByRole("button", { name: /^Find routes for 1 trip/ });
  await expect(findAll).toBeVisible();
  await expect.poll(() => calls.routes).toBe(3);
  await findAll.click();
  await expect(page.getByText(compare.notSearched)).toHaveCount(0);
  await expect.poll(() => calls.routes).toBe(4);

  // Up to five trips: the menu then says why every item is off.
  await quickAdd(page, compare.quick.nextTwoDays);
  await quickAdd(page, compare.quick.later);
  await expect(columns(page)).toHaveCount(5);
  await page.getByRole("button", { name: compare.menu }).click();
  await expect(page.getByText(compare.full).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("button", { name: compare.quick.copy })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: compare.stop }).click();
  await expect(viewTab(page, trip.tabTrips)).toHaveCount(0);
  await page.getByRole("button", { name: compare.undo }).click();
  await expect(columns(page)).toHaveCount(5);
});

test("chooses where a compared trip sleeps in its own column, searching nothing", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  await quickAdd(page, compare.quick.nextDay);
  const second = columns(page).nth(1);
  await expect(second.getByText("No nights")).toBeVisible();

  await second.getByText("Day 1 stops").click();
  await second.getByRole("button", { name: "Spend a night at City 52" }).click();
  await expect(second.getByText("2 days, nights at City 52")).toBeVisible();
  // The trip shown above keeps its own nights, and chooses them in its column too.
  const first = columns(page).first();
  await expect(first.getByText("No nights")).toBeVisible();
  await first.getByText("Day 1 stops").click();
  await first.getByRole("button", { name: "Spend a night at City 52" }).click();
  await expect(page).toHaveURL(/night=City\+52/);
  await expect(first.getByText("2 days, nights at City 52")).toBeVisible();
  await expect(second.getByText("2 days, nights at City 52")).toBeVisible();
  expect(calls.routes).toBe(1);
});

test("uses one compared trip, or removes the one being edited above", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  await quickAdd(page, compare.quick.nextTwoDays);
  await expect(columns(page)).toHaveCount(3);

  // Remove on the trip edited above shows the next one in its place.
  await columns(page).first().getByRole("button", { name: compare.remove }).click();
  await expect(columns(page)).toHaveCount(2);
  await expect(columns(page).first().getByText(compare.shownAbove)).toBeVisible();
  await expect(page).toHaveURL(/depart=2026-12-20/);

  // Use this trip keeps that trip alone, in the Days tab.
  await columns(page).nth(1).getByRole("button", { name: compare.use }).click();
  await expect(viewTab(page, trip.tabDays)).toHaveAttribute("aria-selected", "true");
  await expect(viewTab(page, trip.tabTrips)).toHaveCount(0);
  await expect(page).toHaveURL(/depart=2026-12-21/);
  // Back to the trip before, then Undo: both trips are columns again, the one shown selected.
  await page.goBack();
  await expect(page).toHaveURL(/depart=2026-12-20/);
  await page.getByRole("button", { name: compare.undo }).click();
  await viewTab(page, trip.tabTrips).click();
  await expect(columns(page)).toHaveCount(2);
  await expect(columns(page).first().getByText(compare.shownAbove)).toBeVisible();
  await expect(columns(page).nth(1).getByText("Leaves Mon, Dec 21")).toBeVisible();

  // Use on a copy of the trip shown ends comparing too, though the address stays.
  await quickAdd(page, compare.quick.copy);
  await expect(columns(page)).toHaveCount(3);
  await columns(page).last().getByRole("button", { name: compare.use }).click();
  await expect(viewTab(page, trip.tabDays)).toHaveAttribute("aria-selected", "true");
  await expect(viewTab(page, trip.tabTrips)).toHaveCount(0);
});
