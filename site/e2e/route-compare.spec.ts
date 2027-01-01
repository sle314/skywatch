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
  await expect(columns(page)).toHaveCount(0);
  await page.getByRole("button", { name: compare.undo }).click();
  await expect(columns(page)).toHaveCount(5);
});
