import type { Locator, Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import { daySections, sharedTrip, stops } from "./route.helpers";
import { fakeRouteApi } from "./routes-api";
import { entryGone } from "./town-dialog";

test.describe("a stop's forecast in a dialog", () => {
  /** A stop's town button; "City 4" is also the start of "City 40". */
  const townButton = (scope: Page | Locator, name: string) =>
    scope.getByRole("button", { name: `Forecast for ${name}`, exact: true });
  const markedCards = (dialog: Locator) =>
    dialog.getByRole("button", { name: /^Details for .*, (Arrive|Leave) / });
  const literal = (text: string) => text.replace(/[()]/g, "\\$&");
  /** A stop's time (Zagreb's, UTC+1) in the fixture's town clock (UTC+0), and the hour row it
   * rounds to. */
  const townClock = (time: string) => {
    const [hours = 0, minutes = 0] = time.split(":").map(Number);
    expect(minutes === 29 || minutes === 30, "pick another stop").toBe(false);
    return {
      local: `${String(hours - 1).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
      hour: String(hours - 1 + (minutes >= 30 ? 1 : 0)).padStart(2, "0"),
    };
  };
  /** The shown hour (table row or list item) carrying a mark's tag. */
  const markedHour = (dialog: Locator, tag: string) =>
    dialog
      .getByRole("row")
      .or(dialog.getByRole("listitem"))
      .filter({ hasText: tag, visible: true });
  /** Its time comes first, so a tag that holds the same text can't stand in for it. */
  const startsWith = (text: string) => new RegExp(`^\\s*${text}`);

  test("opens a town's forecast with the hour the car gets there marked", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    const opener = townButton(page, "City 4");
    const row = stops(page).filter({ has: opener });
    const time = (await row.getByText(/^\d\d:\d\d$/).textContent()) ?? "";
    const { local, hour } = townClock(time);
    // Below the dialog's first screen, under the day's summaries, so the scroll shows.
    expect(Number(hour)).toBeGreaterThanOrEqual(10);
    const arrive = `Arrive ${time} (${local} local)`;
    // Big enough to tap, the row no taller for it.
    expect((await opener.boundingBox())?.height).toBeGreaterThanOrEqual(32);

    await opener.click();
    const dialog = page.getByRole("dialog", { name: "City 4" });
    await expect(dialog).toHaveAccessibleDescription(
      new RegExp(`You get here \\w{3}, Dec \\d+ at ${literal(`${time} (${local} local)`)}`),
    );
    const card = dialog.getByRole("button", {
      name: new RegExp(`^Details for .*, ${literal(arrive)}$`),
    });
    await expect(card).toHaveCount(1);
    // The card's tag is short, in the town's clock alone, as its day is the town's; both
    // clocks are in the lines above and on the hour.
    await expect(dialog.getByText(`Arrive ${local} local`, { exact: true })).toBeVisible();
    await card.click();
    const marked = markedHour(dialog, arrive);
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveText(startsWith(`${hour}:00`));
    await expect(marked).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();
    await entryGone(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await opener.click();
    await card.click();
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveJSProperty("tagName", "LI");
    await expect(marked).toBeInViewport();
  });

  test("retries a stop's forecast, then marks the arrival", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon", failForecasts: true });
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await townButton(page, "City 4").click();
    const dialog = page.getByRole("dialog", { name: "City 4" });
    await expect(dialog.getByText(messages.forecast.loadFailed)).toBeVisible();

    await page.unrouteAll({ behavior: "wait" });
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await dialog.getByRole("button", { name: messages.forecast.retry }).click();
    await expect(dialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
    await expect(markedCards(dialog)).toHaveCount(1);
  });

  test("marks a night's leaving hour on the next morning, a phone scrolled to a later day's card", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&drive=8`);
    await expect(daySections(page)).toHaveCount(4);
    // The end, reached on the fourth day: its card is three cards down.
    await stops(page)
      .last()
      .getByRole("button", { name: /^Forecast for / })
      .click();
    const endDialog = page.getByRole("dialog");
    const endCard = endDialog.getByRole("button", { name: /^Details for Dec 22, 2026, Arrive / });
    await expect(endCard).toBeInViewport({ ratio: 1 });
    await expect(endDialog.getByRole("button", { name: messages.town.close })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);

    // The night's stop opens day 2, at the time it is left.
    const night = daySections(page).nth(1).getByRole("listitem").first();
    const time = (await night.getByText(/^\d\d:\d\d$/).textContent()) ?? "";
    const { local, hour } = townClock(time);
    await night.getByRole("button", { name: /^Forecast for / }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
    await expect(markedCards(dialog)).toHaveCount(2);
    await expect(
      dialog.getByRole("button", { name: /^Details for Dec 19, 2026, Arrive / }),
    ).toHaveCount(1);
    const leave = `Leave ${time} (${local} local)`;
    const card = dialog.getByRole("button", { name: `Details for Dec 20, 2026, ${leave}` });
    await card.click();
    const marked = markedHour(dialog, leave);
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveText(startsWith(`${hour}:00`));
  });

  test("opens the start without a km or arrival to tell, and marks no hour without a departure", async ({
    page,
  }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=none`);
    await townButton(page, "Zagreb").click();
    const start = page.getByRole("dialog", { name: "Zagreb" });
    await expect(start.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
    // Only its country, and the fixture's clock (UTC) noted.
    await expect(start).toHaveAccessibleDescription(
      `Croatia ${messages.town.hoursIn.replace("{offset}", "UTC")}`,
    );
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);

    await townButton(page, "City 4").click();
    const dialog = page.getByRole("dialog", { name: "City 4" });
    await expect(dialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
    await expect(markedCards(dialog)).toHaveCount(0);
    await expect(dialog).toHaveAccessibleDescription(new RegExp(messages.town.noDeparture));
  });

  test("opens a km mark like a town, and keeps the dialog while the route goes, not bringing it back", async ({
    page,
  }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await townButton(page, "Km 255").click();
    await expect(
      page
        .getByRole("dialog", { name: "Km 255" })
        .getByText("A point on the route 255 km from the start, no town near"),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);

    await townButton(page, "City 4").click();
    const dialog = page.getByRole("dialog", { name: "City 4" });
    await expect(dialog).toBeVisible();

    // The address loses its destination under the open dialog, as Back to it would.
    const start = sharedTrip.slice(0, sharedTrip.indexOf("&to="));
    await page.evaluate((url) => window.history.pushState(null, "", url), start);
    await expect(townButton(page, "City 4")).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);

    await page.evaluate(() => window.history.back());
    await expect(townButton(page, "City 4")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
