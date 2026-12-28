import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import { type PickerSupport, stubPicker } from "./pickers";
import { choose, openSettings, sharedTrip, stops, summaryLine, trip } from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

/** The note under the departure field once a time outside the forecast was left in it. */
const outsideHint = (page: Page) =>
  page.getByText(new RegExp(`^${trip.departureOutside.split(",")[0]},`));

/** Moves the departure on an hour from the keyboard alone, entering the field at its first part. */
async function hourUpByKeyboard(page: Page, field: Locator) {
  await field.blur();
  await field.focus();
  for (let part = 1; part < 4; part++) await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowUp");
}

type Recorded = { addresses: string[]; kept: string[] };

/** Records every address the page writes in place, and every trip it keeps, from the start. */
async function recordWrites(page: Page) {
  await page.addInitScript(() => {
    const recorded: Recorded = { addresses: [], kept: [] };
    Object.assign(window, { recorded });
    const replace = history.replaceState.bind(history);
    history.replaceState = (data, unused, url) => {
      if (url) recorded.addresses.push(String(url));
      replace(data, unused, url);
    };
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "weather-trip") recorded.kept.push(value);
      setItem.call(this, key, value);
    };
  });
  return () => page.evaluate(() => (window as unknown as { recorded: Recorded }).recorded);
}

test.beforeEach(async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
});

test("moves every arrival when another departure is typed", async ({ page }) => {
  await page.goto(sharedTrip);
  await expect(stops(page).last()).toContainText("11:40");
  await openSettings(page);
  await page.getByLabel(trip.departure, { exact: true }).fill("2026-12-20T08:00");
  await expect(page).toHaveURL(/depart=2026-12-20T08%3A00/);
  const start = stops(page).first();
  await expect(start).toContainText("Sun, Dec 20");
  await expect(start).toContainText("08:00");
  await expect(stops(page).filter({ hasText: "Mon, Dec 21" })).toHaveCount(1);
  await expect(stops(page).last()).toContainText("09:40");
});

test.describe("typing a departure into the field's parts", () => {
  // Parts are reached by their place: the year is third and the hour fourth whether the browser
  // puts the month or the day first. Their order follows the machine's region, which neither the
  // page's locale nor Chromium's --lang changes on macOS; a region writing the year first
  // (Japanese, Swedish, Hungarian) would type these into the wrong parts.

  test("writes no year on the way to the one typed, and takes none the forecast doesn't cover", async ({
    page,
  }) => {
    const writes = await recordWrites(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    const typeYear = async (year: string) => {
      await field.blur();
      await field.focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      // Slower than an address commits, or a superseded write would never reach the history.
      await field.pressSequentially(year, { delay: 400 });
    };
    await typeYear("2026");
    await expect(page).toHaveURL(/depart=2026-12-20T12%3A00(&|$)/);

    await typeYear("1999");
    // Nothing is said while typing, as the year passes through others on the way.
    await expect(outsideHint(page)).toHaveCount(0);
    // Tab would only move to the next part.
    await field.blur();
    await expect(outsideHint(page)).toBeVisible();
    await expect(field).toHaveValue("2026-12-20T12:00");
    await expect(page).toHaveURL(/depart=2026-12-20T12%3A00(&|$)/);
    const { addresses, kept } = await writes();
    const wrongYear = (query: string) =>
      query.includes("depart=0") || query.includes("depart=1999");
    expect(addresses.filter(wrongYear)).toEqual([]);
    expect(kept.filter(wrongYear)).toEqual([]);
  });

  test("puts the time back when left with a part cleared or past the forecast, saying why once", async ({
    page,
  }) => {
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    // A live region already there when the hint comes, so a screen reader announces it.
    const hintRegion = page.locator(`#${await field.getAttribute("aria-describedby")}`);
    await expect(hintRegion).toHaveAttribute("role", "status");
    await expect(hintRegion).toBeEmpty();
    await field.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Backspace");
    await expect(hintRegion).toBeEmpty();
    await expect(page).toHaveURL(/depart=2026-12-20T12%3A00(&|$)/);

    // Tab would only move to the next part.
    await field.blur();
    await expect(field).toHaveValue("2026-12-20T12:00");
    await expect(hintRegion).toHaveText(trip.departureIncomplete);
    // The field holds a good time again: only the hint, tied to it, says what happened.
    await expect(field).not.toHaveAttribute("aria-invalid");

    await field.fill("2026-12-21T12:00");
    await expect(page).toHaveURL(/depart=2026-12-21T12%3A00(&|$)/);
    await expect(hintRegion).toBeEmpty();

    // The forecast's hours, 00:00 UTC on the pinned clock's day to 23:00 UTC on its sixteenth,
    // as Zagreb reads them.
    await expect(field).toHaveAttribute("min", "2026-12-19T01:00");
    await expect(field).toHaveAttribute("max", "2027-01-04T00:00");
    await field.fill("2027-02-01T10:00");
    await field.blur();
    await expect(outsideHint(page)).toBeVisible();
    await expect(field).toHaveValue("2026-12-21T12:00");
    await expect(page).toHaveURL(/depart=2026-12-21T12%3A00(&|$)/);

    // Said once: folding the settings and opening them again drops it.
    const edit = page.getByRole("button", { name: trip.editTrip });
    await edit.click();
    await expect(field).toBeHidden();
    await edit.click();
    await expect(field).toHaveValue("2026-12-21T12:00");
    await expect(outsideHint(page)).toHaveCount(0);
  });

  test("opens the calendar on a click anywhere in the field, not on keyboard focus", async ({
    page,
  }) => {
    const pickersAsked = await stubPicker(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    await hourUpByKeyboard(page, field);
    await expect(page).toHaveURL(/depart=2026-12-20T13%3A00(&|$)/);
    expect(await pickersAsked()).toBe(0);

    // The middle of the field, away from the calendar icon at its end.
    await field.click();
    await expect.poll(pickersAsked).toBe(1);
  });

  for (const support of ["refuses", "missing"] satisfies PickerSupport[]) {
    test(`keeps the field working when the browser ${support === "refuses" ? "refuses" : "lacks"} the calendar`, async ({
      page,
    }) => {
      const errors: Error[] = [];
      page.on("pageerror", (error) => errors.push(error));
      await stubPicker(page, support);
      await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
      const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
      await field.click();
      await hourUpByKeyboard(page, field);
      await expect(page).toHaveURL(/depart=2026-12-20T13%3A00(&|$)/);
      expect(errors).toEqual([]);
    });
  }
});

test("lists only the towns without a departure, and keeps it so", async ({ page }) => {
  await page.goto(sharedTrip);
  await expect(stops(page).first()).toContainText(/\d km\/h/);
  await openSettings(page);
  const timed = page.getByRole("checkbox", { name: trip.timed });
  await expect(timed).toBeChecked();

  await timed.uncheck();
  await expect(page).toHaveURL(/depart=none/);
  await expect(page.getByLabel(trip.departure, { exact: true })).toHaveCount(0);
  await expect(stops(page)).toHaveCount(55);
  const list = page.getByRole("list", { name: trip.stops });
  await expect(list).not.toContainText("10:00");
  await expect(list).not.toContainText("Sat, Dec 19");
  await expect(list).not.toContainText(/\d km\/h/);
  await expect(stops(page).last()).toContainText("Lisbon");
  await expect(page.getByText(trip.nonStop)).toHaveCount(0);
  await expect(page.getByText(/^Times in /)).toHaveCount(0);

  // Finding another destination keeps the trip without a departure. A click on the place
  // chosen swaps it for the search, ready to type in.
  await page.getByRole("button", { name: "Change Lisbon, Portugal" }).click();
  await expect(page.getByRole("searchbox", { name: trip.endSearch })).toBeFocused();
  await choose(page, trip.endSearch, "Oslo", "Choose Oslo, Norway");
  // Nothing is searched until asked, which a note under the places says, with its own button.
  const prompt = page.getByRole("status").filter({ hasText: trip.findPrompt });
  await expect(prompt).toBeVisible();
  await page.getByRole("button", { name: trip.findPromptButton, exact: true }).click();
  await expect(page).toHaveURL(/to=Oslo.*depart=none/);
  await expect(prompt).toHaveCount(0);
  await expect(stops(page).last()).toContainText("Oslo");
  await expect(list).not.toContainText(/\d km\/h/);

  // Other places found, the form folds again.
  await openSettings(page);
  await timed.check();
  await expect(page).not.toHaveURL(/depart=/);
  await expect(page.getByLabel(trip.departure, { exact: true })).toHaveValue("2026-12-19T10:00");
  await expect(stops(page).first()).toContainText("10:00");
  await expect(stops(page).first()).toContainText(/\d km\/h/);
});

test("moves the departure to another day from the date above the days, keeping its time", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00`);
  const date = page.getByLabel(trip.leavesOn);
  await expect(date).toHaveValue("2026-12-20");
  await date.fill("2026-12-21");
  await expect(page).toHaveURL(/depart=2026-12-21T10%3A00/);
  await expect(summaryLine(page)).toHaveText(/Mon, Dec 21, 10:00/);
  // Typing a year passes through others (0002, 0020) without a refusal or a write.
  await date.blur();
  await date.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await date.pressSequentially("202", { delay: 400 });
  await expect(outsideHint(page)).toHaveCount(0);
  await page.keyboard.press("6");
  await expect(date).toHaveValue("2026-12-21");
  // A day past the forecast is refused on leaving and put back.
  await date.fill("2027-03-01");
  await expect(outsideHint(page)).toHaveCount(0);
  await date.blur();
  await expect(outsideHint(page)).toBeVisible();
  await expect(date).toHaveValue("2026-12-21");
  await expect(page).toHaveURL(/depart=2026-12-21T10%3A00/);
});
