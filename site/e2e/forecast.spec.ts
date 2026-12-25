import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { expectFitsCards, useLargeFont } from "./large-font";
import { auckland, fakeOpenMeteo, lisbon, oslo, withCities } from "./open-meteo";

// Pages visited before stay in the document, hidden, so only the shown one's panel counts.
const desktop = (page: Page) => page.locator("aside").filter({ visible: true });

async function addCity(page: Page, query: string, label: string) {
  await page.getByRole("searchbox", { name: messages.cities.search }).first().fill(query);
  await page.getByRole("button", { name: label }).click();
}

test("compares added cities day by day", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/compare");
  await expect(page.getByRole("heading", { name: messages.forecast.compareTitle })).toBeVisible();
  await expect(page.getByText(messages.forecast.noCities)).toBeVisible();

  await addCity(page, "Lisbon", "Add Lisbon, Portugal");
  await addCity(page, "Oslo", "Add Oslo, Norway");
  await expect(page.getByText("2 locations on the same day")).toBeVisible();

  const rows = page.getByRole("main").getByRole("listitem");
  await expect(page.getByRole("heading", { name: "Saturday" })).toBeVisible();
  await expect(rows.filter({ hasText: "Lisbon" }).getByText("Clear").first()).toBeVisible();
  await expect(rows.filter({ hasText: "Oslo" }).getByText("Slight snow").first()).toBeVisible();

  await page.getByRole("button", { name: messages.forecast.nextDay }).click();
  await expect(page.getByRole("heading", { name: "Sunday" })).toBeVisible();
  // Oslo, added last, is also the city Single city would show.
  await expect(page).toHaveURL(/\/compare\?date=2026-12-20&city=59\.91273-10\.74609$/);
  await expect(rows.filter({ hasText: "Lisbon" }).getByText("Slight rain").first()).toBeVisible();

  // The fixtures hold four days, so the fifth has no forecast yet.
  // Each step counts on from the address's date, so wait for it before the next.
  for (const date of ["2026-12-21", "2026-12-22", "2026-12-23"]) {
    await page.getByRole("button", { name: messages.forecast.nextDay }).click();
    await expect(page).toHaveURL(new RegExp(`\\/compare\\?date=${date}&`));
  }
  await expect(page.getByText("No forecast yet for Wed, Dec 23")).toHaveCount(2);

  // The cities stay after a reload.
  await page.reload();
  await expect(desktop(page).getByText("2 locations")).toBeVisible();
});

test("shows one city's days and a day's hours", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  await page.goto("/city");
  await expect(page.getByRole("heading", { name: "Lisbon", level: 1 })).toBeVisible();
  const cards = page.getByRole("button", { name: /^Details for/ });
  await expect(cards).toHaveCount(4);

  await page.getByRole("button", { name: "Details for Dec 19, 2026" }).click();
  await expect(page.getByRole("heading", { name: messages.detail.hourly })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(25);
  await page.getByRole("button", { name: messages.detail.back }).click();
  await expect(cards).toHaveCount(4);

  await desktop(page).getByRole("button", { name: /^Oslo/ }).click();
  await expect(page.getByRole("heading", { name: "Oslo", level: 1 })).toBeVisible();

  await page.getByRole("slider").focus();
  await page.keyboard.press("Home");
  await expect(page.getByText("1d", { exact: true })).toBeVisible();
  await expect(cards).toHaveCount(1);
});

test("keeps focus on the day it opens and goes back to", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon]);
  await page.goto("/city");
  const card = page.getByRole("button", { name: "Details for Dec 19, 2026" });
  await card.click();
  await expect(page.getByRole("button", { name: messages.detail.back })).toBeFocused();
  await page.getByRole("button", { name: messages.detail.back }).click();
  await expect(card).toBeFocused();
});

// The popup zooms in over 100 ms, so its box is read once that has run.
async function settled(dialog: Locator) {
  await dialog.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  const box = await dialog.boundingBox();
  if (!box) throw new Error("dialog not laid out");
  return box;
}

/** Closed in the page, the dialog takes its history entry back a moment later. */
const entryGone = (page: Page) =>
  expect.poll(() => page.evaluate(() => window.history.state?.townDialog)).toBeUndefined();

test.describe("a city's forecast in a dialog", () => {
  test("opens a city's forecast in a dialog, focus kept inside as a day opens and closes", async ({
    page,
  }) => {
    const calls = await fakeOpenMeteo(page);
    await withCities(page, [lisbon, oslo]);
    await page.goto("/compare");
    const opener = page.getByRole("button", { name: "Forecast for Lisbon" });
    await expect(page.getByRole("main").getByText("Clear").first()).toBeVisible();
    const asked = calls.forecasts;

    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Lisbon" });
    const cards = dialog.getByRole("button", { name: /^Details for Dec/ });
    await expect(cards).toHaveCount(4);
    const card = dialog.getByRole("button", { name: "Details for Dec 19, 2026" });
    await card.click();
    await expect(dialog.getByRole("row")).toHaveCount(25);
    // Focus stays inside the dialog as a day opens and closes.
    const back = dialog.getByRole("button", { name: messages.detail.back });
    await expect(back).toBeFocused();
    await back.click();
    await expect(cards).toHaveCount(4);
    await expect(card).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);
    await expect(opener).toBeFocused();

    await opener.click();
    await expect(cards).toHaveCount(4);
    expect(calls.forecasts).toBe(asked);
  });

  test("opens a compared day's hours from its card, a later day's too", async ({ page }) => {
    await fakeOpenMeteo(page);
    await withCities(page, [lisbon, oslo]);
    await page.goto("/compare");
    const rows = page.getByRole("main").getByRole("listitem");
    const lisbonCard = rows
      .filter({ hasText: "Lisbon" })
      .getByRole("button", { name: "Details for Lisbon on Dec 19, 2026" });
    await expect(lisbonCard).toHaveCount(1);
    // The card's button is named alone; the day's weather stays readable beside it.
    const lisbonDay = rows.filter({ hasText: "Lisbon" }).getByRole("article");
    await expect(lisbonDay.getByRole("button")).toHaveAccessibleName(
      "Details for Lisbon on Dec 19, 2026",
    );
    await expect(lisbonDay.getByText("Morning")).toBeVisible();
    // Each fact is named in text, as no tooltip shows through the covering button.
    await expect(lisbonDay.getByText(messages.day.chance).first()).toBeAttached();
    await expect(
      rows
        .filter({ hasText: "Oslo" })
        .getByRole("button", { name: "Details for Oslo on Dec 19, 2026" }),
    ).toHaveCount(1);

    await lisbonCard.click();
    const dialog = page.getByRole("dialog", { name: "Lisbon" });
    await expect(dialog.getByRole("heading", { name: "Saturday" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: messages.town.close })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);

    await page.goto("/compare?date=2026-12-20");
    await page.getByRole("button", { name: "Details for Oslo on Dec 20, 2026" }).click();
    await expect(
      page.getByRole("dialog", { name: "Oslo" }).getByRole("heading", { name: "Sunday" }),
    ).toBeVisible();
  });

  test("notes the town's clock only when it isn't the viewer's", async ({ page }) => {
    await fakeOpenMeteo(page);
    await withCities(page, [lisbon, oslo]);
    await page.goto("/compare");
    // The viewer is in Zagreb, on Oslo's clock and an hour ahead of Lisbon's.
    const note = (offset: string) => messages.town.hoursIn.replace("{offset}", offset);
    await page.getByRole("button", { name: "Forecast for Lisbon" }).click();
    await expect(page.getByRole("dialog", { name: "Lisbon" })).toHaveAccessibleDescription(
      new RegExp(`${note("UTC")}$`),
    );
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);
    await page.getByRole("button", { name: "Forecast for Oslo" }).click();
    const osloDialog = page.getByRole("dialog", { name: "Oslo" });
    await expect(osloDialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
    await expect(osloDialog).toHaveAccessibleDescription("Norway");
  });

  test("closes on Back, staying on the page", async ({ page }) => {
    await fakeOpenMeteo(page);
    await withCities(page, [lisbon]);
    await page.goto("/city");
    await page.getByRole("link", { name: messages.views.compare }).click();
    await expect(page).toHaveURL(/\/compare$/);
    const opener = page.getByRole("button", { name: "Forecast for Lisbon" });
    await opener.click();
    await expect(page.getByRole("dialog", { name: "Lisbon" })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/compare$/);
    await expect(opener).toBeFocused();

    // Closed in the page, its entry goes with it, so Back then leaves as before.
    await opener.click();
    await expect(page.getByRole("dialog", { name: "Lisbon" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/city$/);
  });

  test("reopens a held town on its own day", async ({ page }) => {
    await fakeOpenMeteo(page);
    await withCities(page, [lisbon]);
    await page.goto("/compare");
    await page.getByRole("button", { name: "Details for Lisbon on Dec 19, 2026" }).click();
    const dialog = page.getByRole("dialog", { name: "Lisbon" });
    await expect(dialog.getByRole("heading", { name: "Saturday" })).toBeVisible();
    await page.keyboard.press("Escape");
    await entryGone(page);
    await page.getByRole("button", { name: "Forecast for Lisbon" }).click();
    await expect(dialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
  });

  test("says when the forecast can't load, and retries", async ({ page }) => {
    await fakeOpenMeteo(page, { failForecasts: true });
    await withCities(page, [lisbon]);
    await page.goto("/compare");
    await page.getByRole("button", { name: "Forecast for Lisbon" }).click();
    const dialog = page.getByRole("dialog", { name: "Lisbon" });
    await expect(dialog.getByText(messages.forecast.loadFailed)).toBeVisible();

    await page.unrouteAll({ behavior: "wait" });
    await fakeOpenMeteo(page);
    await dialog.getByRole("button", { name: messages.forecast.retry }).click();
    await expect(dialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
  });

  test("fills a phone's screen, and is centred on a desktop", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fakeOpenMeteo(page);
    await withCities(page, [lisbon]);
    await page.goto("/compare");
    await page.getByRole("button", { name: "Forecast for Lisbon" }).click();
    const dialog = page.getByRole("dialog", { name: "Lisbon" });
    await dialog.getByRole("button", { name: "Details for Dec 19, 2026" }).click();
    await expect(dialog.getByRole("listitem").first()).toBeVisible();
    await expect(dialog.getByRole("table")).toBeHidden();
    expect(await settled(dialog)).toEqual({ x: 0, y: 0, width: 390, height: 844 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole("button", { name: "Forecast for Lisbon" }).click();
    const box = await settled(page.getByRole("dialog", { name: "Lisbon" }));
    expect(box.width).toBeLessThan(1280);
    expect(Math.abs(box.x - (1280 - box.x - box.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y - (720 - box.y - box.height))).toBeLessThanOrEqual(1);
    expect(Math.abs(box.height - 720 * 0.85)).toBeLessThanOrEqual(1);
  });
});

test("reorders, reverses and removes cities", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  await page.goto("/compare");
  const names = desktop(page).getByRole("listitem");
  await expect(names).toHaveText([/Lisbon/, /Oslo/]);

  await desktop(page).getByRole("button", { name: messages.cities.reverse }).click();
  await expect(names).toHaveText([/Oslo/, /Lisbon/]);

  // Keyboard dragging: pick up, move down one place, drop.
  const handle = desktop(page).getByRole("button", { name: "Reorder Oslo" });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  // The sensor starts listening for arrow keys a moment after the pick-up, so keep pressing.
  await expect(async () => {
    await page.keyboard.press("ArrowDown");
    await expect(desktop(page).getByRole("status")).toContainText(lisbon.id, { timeout: 200 });
  }).toPass();
  await page.keyboard.press("Space");
  await expect(names).toHaveText([/Lisbon/, /Oslo/]);

  await desktop(page).getByRole("button", { name: "Remove Lisbon" }).click();
  await expect(names).toHaveText([/Oslo/]);
});

const saveDialog = (page: Page) => page.getByRole("dialog", { name: messages.savedLists.title });

async function openSave(page: Page) {
  await desktop(page).getByRole("button", { name: messages.savedLists.saveButton }).click();
  return saveDialog(page);
}

test("saves the cities as a list, updates it, and deletes it from the Lists page", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/compare");

  const dialog = await openSave(page);
  // Accounts are off in e2e: the header says no one is signed in, so the lists are this
  // browser's, and the dialog doesn't wait on an account.
  await expect(dialog.getByText(messages.savedLists.keptInBrowser)).toBeVisible();
  await expect(dialog.getByText(messages.savedLists.loading)).toHaveCount(0);
  await dialog.getByLabel(messages.savedLists.name).fill("Trip");
  await dialog.getByRole("button", { name: messages.savedLists.save }).click();
  await expect(dialog.getByText("Saved Trip")).toBeVisible();
  // The cities are now that list, unchanged.
  await expect(dialog.getByText("Opened from Trip")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Update “Trip”" })).toBeDisabled();
  await expect(dialog.getByText("No changes since Trip was saved")).toBeVisible();

  await dialog.getByLabel(messages.savedLists.saveAsNew).fill("trip");
  await dialog.getByRole("button", { name: messages.savedLists.save }).click();
  await expect(dialog.getByText(messages.savedLists.duplicate)).toBeVisible();
  // Nothing is offered to move anywhere while signed out.
  await expect(dialog.getByText(messages.savedLists.moveHint)).toHaveCount(0);
  await dialog.getByRole("button", { name: messages.savedLists.close }).click();

  await desktop(page).getByRole("button", { name: "Remove Lisbon" }).click();
  await expect(desktop(page).getByText("1 location")).toBeVisible();
  await openSave(page);
  await dialog.getByRole("button", { name: "Update “Trip”" }).click();
  await expect(dialog.getByText("Updated Trip")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Update “Trip”" })).toBeDisabled();

  await dialog.getByRole("link", { name: messages.savedLists.seeAll }).click();
  await expect(page).toHaveURL(/\/lists$/);
  const card = page.getByRole("list", { name: messages.lists.cards }).getByRole("listitem");
  await expect(card).toContainText("1 location · Oslo");
  await page.getByRole("button", { name: "Delete Trip" }).click();
  await expect(page.getByText(messages.lists.empty)).toBeVisible();

  // Without cities there is nothing to save.
  await page.getByRole("link", { name: messages.views.compare }).click();
  await desktop(page).getByRole("button", { name: "Remove Oslo" }).click();
  await expect(
    desktop(page).getByRole("button", { name: messages.savedLists.saveButton }),
  ).toBeDisabled();
});

test("visits each place on its own day of the trip", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/compare");
  const rows = page.getByRole("main").getByRole("listitem");
  const lisbonRow = rows.filter({ hasText: "Lisbon" });
  const osloRow = rows.filter({ hasText: "Oslo" });
  await expect(osloRow.getByLabel(messages.forecast.visitDay)).toHaveCount(0);

  await page.getByRole("button", { name: messages.forecast.chooseDays }).click();
  await osloRow
    .getByLabel(messages.forecast.visitDay)
    .selectOption({ label: "Day 3 · Mon, Dec 21" });
  await expect(osloRow.getByRole("heading", { name: /Day 3 · Mon, Dec 21/ })).toBeVisible();
  // The fixture's Dec 21 in Oslo is foggy; Lisbon stays on the stepper's Saturday.
  await expect(osloRow.getByText("Fog").first()).toBeVisible();
  await expect(lisbonRow.getByText("Clear").first()).toBeVisible();

  // Two days on, Oslo's day is past the four the fixture holds.
  await page.getByRole("button", { name: messages.forecast.nextDay }).click();
  await page.getByRole("button", { name: messages.forecast.nextDay }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-21$/);
  await expect(osloRow.getByText("No forecast yet for Wed, Dec 23")).toBeVisible();
  await expect(lisbonRow.getByText("Thunderstorm").first()).toBeVisible();

  await page.reload();
  await expect(osloRow.getByText("No forecast yet for Wed, Dec 23")).toBeVisible();

  // A list saved with days keeps them, and the day it was saved on as its first.
  const dialog = await openSave(page);
  await dialog.getByLabel(messages.savedLists.name).fill("Days");
  await dialog.getByRole("button", { name: messages.savedLists.save }).click();
  await expect(dialog.getByText("Saved Days")).toBeVisible();
  await dialog.getByRole("button", { name: messages.savedLists.close }).click();

  await page.getByRole("button", { name: messages.forecast.sameDay }).click();
  await expect(osloRow.getByLabel(messages.forecast.visitDay)).toHaveCount(0);
  await page.goto("/lists");
  await expect(page.getByText("2 locations over 3 days · Lisbon → Oslo")).toBeVisible();
  await page.getByRole("button", { name: "Open Days in Compare cities" }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-21$/);
  await expect(page.getByRole("heading", { name: "Monday" })).toBeVisible();
  await expect(osloRow.getByRole("heading", { name: /Day 3 · Wed, Dec 23/ })).toBeVisible();

  // Updated from the single city's page, the list keeps the trip's first day, which the
  // comparison shows again on coming back.
  await page.getByRole("link", { name: messages.views.city }).click();
  await expect(page).toHaveURL(/\/city\?date=2026-12-21$/);
  await openSave(page);
  await expect(dialog.getByRole("button", { name: "Update “Days”" })).toBeDisabled();
  await dialog.getByRole("button", { name: messages.savedLists.close }).click();
  await desktop(page).getByRole("button", { name: "Remove Lisbon" }).click();
  await openSave(page);
  await dialog.getByRole("button", { name: "Update “Days”" }).click();
  await expect(dialog.getByText("Updated Days")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Update “Days”" })).toBeDisabled();
  await dialog.getByRole("button", { name: messages.savedLists.close }).click();
  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page.getByRole("heading", { name: "Monday" })).toBeVisible();
});

test("switches to a compact view and keeps it", async ({ page }) => {
  const calls = await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  await page.goto("/compare");
  const rows = page.getByRole("main").getByRole("listitem");
  const lisbonRow = rows.filter({ hasText: "Lisbon" });
  const osloRow = rows.filter({ hasText: "Oslo" });
  const toggle = page.getByRole("button", { name: messages.forecast.compactView });
  await expect(lisbonRow.getByText("Morning")).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  const asked = calls.forecasts;

  const list = page
    .getByRole("main")
    .getByRole("list")
    .filter({ has: page.getByRole("button", { name: /^Details for Lisbon/ }) });
  await expect(list).toHaveCSS("display", "block");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toBeFocused();
  await expect(list).toHaveCSS("display", "grid");
  await expect(lisbonRow.getByText("06:00")).toBeVisible();
  await expect(lisbonRow.getByText(/^\d+%$/).first()).toBeVisible();
  // Condition words and the chance's name stay for screen readers only.
  await expect(lisbonRow.getByText("Clear").first()).toBeAttached();
  await expect(osloRow.getByText("Slight snow").first()).toBeAttached();
  await expect(lisbonRow.getByText(messages.day.chance).first()).toBeAttached();
  await expect(osloRow.getByText(messages.day.chance).first()).toBeAttached();
  await expect(lisbonRow.getByText("Morning")).toHaveCount(0);
  await expect(lisbonRow.getByText(/km\/h/)).toHaveCount(0);

  const lisbonCard = lisbonRow.getByRole("button", { name: "Details for Lisbon on Dec 19, 2026" });
  await lisbonCard.click();
  const day = page.getByRole("dialog", { name: "Lisbon" });
  await expect(day.getByRole("heading", { name: "Saturday" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(lisbonCard).toBeFocused();

  await page.getByRole("button", { name: "Forecast for Lisbon" }).click();
  await expect(page.getByRole("dialog", { name: "Lisbon" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(calls.forecasts).toBe(asked);

  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(lisbonCard).toBeVisible();
  await expect(list).toHaveCSS("display", "grid");
  await expect(lisbonRow.getByText("Morning")).toHaveCount(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(lisbonRow.getByText("Morning")).toBeVisible();
  await page.reload();
  await expect(lisbonRow.getByText("Morning")).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("draws the days slider's track and fill in forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon]);
  await page.goto("/compare");
  const slider = page.getByRole("slider", { name: messages.forecast.days });
  await expect(slider).toBeAttached();
  const drawn = await slider.evaluate((input) => {
    const root = input.closest('[data-slot="slider"]');
    const track = root?.querySelector('[data-slot="slider-track"]');
    const fill = root?.querySelector('[data-slot="slider-range"]');
    return {
      outline: track ? getComputedStyle(track).outlineStyle : null,
      fill: fill ? getComputedStyle(fill).backgroundColor : null,
      page: getComputedStyle(document.body).backgroundColor,
    };
  });
  expect(drawn.outline).toBe("solid");
  expect(drawn.fill).not.toBeNull();
  expect(drawn.fill).not.toBe(drawn.page);
});

test("keeps the compact toggle's focus outline in forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  await page.goto("/compare");
  const toggle = page.getByRole("button", { name: messages.forecast.compactView });
  await expect(toggle).toBeVisible();
  // Forced colours paint the outline in the system's colour only while the button isn't opted out.
  const outline = () =>
    toggle.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        adjust: style.forcedColorAdjust,
        style: style.outlineStyle,
        color: style.outlineColor,
        page: getComputedStyle(document.body).backgroundColor,
        apart:
          Number.parseFloat(style.outlineOffset) > 0 ||
          style.outlineColor !== style.backgroundColor,
      };
    });
  await toggle.focus();
  for (const pressed of ["false", "true"]) {
    await expect(toggle).toHaveAttribute("aria-pressed", pressed);
    // Pressed, the fill is the ring's Highlight, so only a gap or another colour sets the ring apart.
    await expect.poll(outline).toMatchObject({ adjust: "auto", style: "solid", apart: true });
    const ring = await outline();
    expect(ring.color).not.toBe(ring.page);
    await page.keyboard.press("Enter");
  }
});

test("opens compact when this browser chose it before", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  await page.addInitScript(() => localStorage.setItem("weather-compare-layout", "compact"));
  await page.goto("/compare");
  await expect(page.getByRole("button", { name: messages.forecast.compactView })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("button", { name: "Details for Lisbon on Dec 19, 2026" }),
  ).toBeVisible();
  await expect(page.getByRole("main").getByText("Morning")).toHaveCount(0);
});

test.describe("in the compact view", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("weather-compare-layout", "compact"));
  });

  test("retries each city's failed forecast in its own card", async ({ page }) => {
    await fakeOpenMeteo(page, { failForecasts: true });
    await withCities(page, [lisbon, oslo]);
    await page.goto("/compare");
    const rows = page.getByRole("main").getByRole("listitem");
    const lisbonRow = rows.filter({ hasText: "Lisbon" });
    const osloRow = rows.filter({ hasText: "Oslo" });
    for (const row of [lisbonRow, osloRow]) {
      await expect(row.getByText(messages.forecast.loadFailed)).toBeVisible();
      await expect(row.getByRole("button", { name: messages.forecast.retry })).toBeVisible();
    }

    await page.unrouteAll({ behavior: "wait" });
    await fakeOpenMeteo(page);
    await lisbonRow.getByRole("button", { name: messages.forecast.retry }).click();
    await osloRow.getByRole("button", { name: messages.forecast.retry }).click();
    await expect(
      lisbonRow.getByRole("button", { name: "Details for Lisbon on Dec 19, 2026" }),
    ).toBeVisible();
    await expect(
      osloRow.getByRole("button", { name: "Details for Oslo on Dec 19, 2026" }),
    ).toBeVisible();
  });

  test("chooses each city's day in its own card", async ({ page }) => {
    await fakeOpenMeteo(page);
    await withCities(page, [lisbon, oslo]);
    await page.goto("/compare");
    const rows = page.getByRole("main").getByRole("listitem");
    const lisbonRow = rows.filter({ hasText: "Lisbon" });
    const osloRow = rows.filter({ hasText: "Oslo" });

    await page.getByRole("button", { name: messages.forecast.chooseDays }).click();
    await expect(lisbonRow.getByLabel(messages.forecast.visitDay)).toBeVisible();
    await osloRow
      .getByLabel(messages.forecast.visitDay)
      .selectOption({ label: "Day 2 · Sun, Dec 20" });
    await expect(osloRow.getByRole("heading", { name: /Day 2 · Sun, Dec 20/ })).toBeVisible();
    // The fixture's Dec 20 in Oslo is overcast all day.
    await expect(osloRow.getByText("Overcast").first()).toBeAttached();

    // The fixtures hold Dec 19 to 22; Oslo, a day on, runs out a day sooner.
    for (const date of ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]) {
      await page.getByRole("button", { name: messages.forecast.nextDay }).click();
      await expect(page).toHaveURL(new RegExp(`\\/compare\\?date=${date}$`));
    }
    await expect(lisbonRow.getByText("No forecast yet for Wed, Dec 23")).toBeVisible();
    await expect(osloRow.getByText("No forecast yet for Thu, Dec 24")).toBeVisible();
  });

  test("puts a long name's country on its own line, both in full on hover and in its dialog", async ({
    page,
  }) => {
    await fakeOpenMeteo(page);
    const name = "Llanfairpwllgwyngyllgogerychwyrndrobwll";
    const country = "United Kingdom of Great Britain";
    await withCities(page, [{ ...lisbon, name, country }]);
    await page.goto("/compare");
    const heading = page.getByRole("main").getByRole("heading", { name: new RegExp(name) });
    const nameButton = heading.getByRole("button");
    await expect(nameButton).toHaveAttribute("title", `${name}, ${country}`);
    await expect(heading.getByText(country)).toBeVisible();
    const [nameBox, countryBox] = await heading.evaluate((element) => {
      const button = element.querySelector("button");
      const place = button?.nextElementSibling;
      if (!button || !place) throw new Error("heading without its name and country");
      return [button.getBoundingClientRect().toJSON(), place.getBoundingClientRect().toJSON()];
    });
    expect(countryBox.top).toBeGreaterThanOrEqual(nameBox.bottom);
    expect(countryBox.width).toBeGreaterThan(40);

    // A phone can't hover, so the dialog the name opens shows both whole.
    await page.setViewportSize({ width: 320, height: 800 });
    await nameButton.click();
    const dialog = page.getByRole("dialog", { name });
    const title = dialog.getByRole("heading", { name });
    await expect(title).toBeVisible();
    await expect(dialog.getByText(country)).toBeVisible();
    const fits = await title.evaluate((element) => element.scrollWidth <= element.clientWidth);
    expect(fits).toBe(true);
  });

  // Two columns fit a 360 px phone with about 4 px to spare, less than a classic scrollbar takes,
  // so two cities keep the list too short to scroll.
  test("sets two cities side by side on a 360 or 390 px phone", async ({ page }) => {
    await fakeOpenMeteo(page);
    await withCities(page, [lisbon, oslo]);
    for (const width of [360, 390]) {
      await test.step(`at ${width} px`, async () => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/compare");
        await expect(
          page.getByRole("button", { name: messages.forecast.compactView }),
        ).toBeVisible();
        await expect(page.getByRole("button", { name: /^Details for Oslo/ })).toBeVisible();
        const list = page.getByRole("main").getByRole("list");
        expect(await list.evaluate((element) => element.closest("section")?.scrollHeight)).toBe(
          await list.evaluate((element) => element.closest("section")?.clientHeight),
        );
        const [first, second] = await list
          .getByRole("listitem")
          .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
        expect(second.top).toBe(first.top);
        expect(second.left).toBeGreaterThanOrEqual(first.right);
      });
    }
  });

  test.describe("on a 320 px phone", () => {
    test.use({ viewport: { width: 320, height: 800 } });

    test("sets the cities in one column that fits", async ({ page }) => {
      await fakeOpenMeteo(page);
      await withCities(page, [lisbon, oslo]);
      await page.goto("/compare");
      await expect(page.getByRole("button", { name: /^Details for Oslo/ })).toBeVisible();
      const list = page.getByRole("main").getByRole("list");
      const [first, second] = await list
        .getByRole("listitem")
        .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
      expect(second.left).toBe(first.left);
      expect(second.top).toBeGreaterThanOrEqual(first.bottom);
      const overflowing = await list.getByRole("listitem").evaluateAll(
        (items) =>
          items.flatMap((item) => {
            const edge = item.getBoundingClientRect().right;
            return [...item.querySelectorAll("*")].filter(
              (each) => each.getBoundingClientRect().right > edge + 0.5,
            );
          }).length,
      );
      expect(overflowing).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    });
  });

  test.describe("on a 360 px phone set to a large font", () => {
    test.use({ viewport: { width: 360, height: 800 } });

    test("fits its column, cards, date bar, tabs and days slider in the phone's width", async ({
      page,
    }) => {
      await fakeOpenMeteo(page);
      await withCities(page, [lisbon, oslo]);
      await page.goto("/compare");
      await page.addStyleTag({ content: "html { font-size: 40px !important; }" });
      await expect(page.getByRole("button", { name: /^Details for Oslo/ })).toBeVisible();
      const list = page.getByRole("main").getByRole("list");
      const grid = await list.evaluate((element) => ({
        scroll: element.scrollWidth,
        client: element.clientWidth,
      }));
      expect(grid.scroll).toBe(grid.client);
      const overflowing = await list.getByRole("listitem").evaluateAll(
        (items) =>
          items.flatMap((item) => {
            const edge = item.getBoundingClientRect().right;
            return [...item.querySelectorAll("*")].filter(
              (each) => each.getBoundingClientRect().right > edge + 0.5,
            );
          }).length,
      );
      expect(overflowing).toBe(0);

      // Nothing scrolls sideways: not the panel under the date bar, nor a tab's label.
      const [panelScroll, panelClient] = await list.evaluate((element) => {
        const panel = element.closest("section");
        return [panel?.scrollWidth, panel?.clientWidth];
      });
      expect(panelScroll).toBe(panelClient);
      const tabs = page.getByRole("navigation", { name: messages.views.label }).getByRole("link");
      const cutTabs = await tabs.evaluateAll(
        (links) => links.filter((link) => link.scrollWidth > link.clientWidth).length,
      );
      expect(cutTabs).toBe(0);
      const slider = page.getByRole("slider", { name: messages.forecast.days });
      const sliderEnd = await slider.evaluate(
        (input) => input.closest('[data-slot="slider"]')?.getBoundingClientRect().right ?? Infinity,
      );
      expect(sliderEnd).toBeLessThanOrEqual(360);

      // The date bar shows the short weekday on one line rather than break the full one.
      const weekday = page.getByRole("heading", { name: "Saturday" });
      await expect(weekday.locator("[aria-hidden]")).toHaveText("Sat");
      await expect(weekday.locator("[aria-hidden]")).toBeVisible();
      const lines = await weekday.evaluate(
        (element) => element.clientHeight / Number.parseFloat(getComputedStyle(element).fontSize),
      );
      expect(lines).toBeLessThan(2);

      // A full card's hour columns wrap rather than run their times and temperatures together.
      // The controls fill the screen at this size and cover the toggle, so press it by keyboard.
      const toggle = page.getByRole("button", { name: messages.forecast.compactView });
      await toggle.press("Enter");
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      const card = page.getByRole("main").getByRole("article").first();
      const [columnCount, overlaps] = await card.evaluate((article) => {
        const columns = [...(article.children[1]?.children ?? [])].map((column) => {
          const boxes = [...column.querySelectorAll("*")]
            .map((each) => each.getBoundingClientRect())
            .filter((box) => box.width > 0 && box.height > 0);
          return {
            left: Math.min(...boxes.map((box) => box.left)),
            right: Math.max(...boxes.map((box) => box.right)),
            top: Math.min(...boxes.map((box) => box.top)),
            bottom: Math.max(...boxes.map((box) => box.bottom)),
          };
        });
        const overlapping = columns.filter((a, i) =>
          columns.some(
            (b, j) =>
              i !== j &&
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom,
          ),
        ).length;
        return [columns.length, overlapping];
      });
      expect(columnCount).toBe(5);
      expect(overlaps).toBe(0);
    });
  });
});

test("fits a city's days on a 360 px phone set to a large font", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon]);
  await page.goto("/city");
  await useLargeFont(page);
  await expectFitsCards(page, page.getByRole("main").getByRole("article"));
});

test("raises the forecast days to reach a date in the address", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon]);
  await page.goto("/compare?date=2026-12-31");
  await expect(page.getByRole("heading", { name: "Thursday" })).toBeVisible();
  await expect(page.getByText("13d", { exact: true })).toBeVisible();
});

test("keeps a date in the address reached after Days is lowered", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon]);
  await page.goto("/compare?date=2026-12-31");
  const daysShown = page.getByText("13d", { exact: true }).filter({ visible: true });
  await expect(page.getByRole("heading", { name: "Thursday" })).toBeVisible();
  await expect(daysShown).toBeVisible();

  // The cities have no days, so only the date asked for holds Days up.
  await page.getByRole("slider").filter({ visible: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Home");
  await expect(daysShown).toBeVisible();
  await expect(page.getByRole("heading", { name: "Thursday" })).toBeVisible();

  // Back to the same date on the kept Compare page, after a visit to another view.
  await page.getByRole("link", { name: messages.views.city }).click();
  await expect(page.getByRole("heading", { name: "Lisbon", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-31&days=1$/);
  await expect(page.getByRole("heading", { name: "Thursday" })).toBeVisible();
  await expect(daysShown).toBeVisible();
});

test("compares each city on its own calendar, a city already on tomorrow on its today", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  // 13:00 in Zagreb, already 01:00 the next day in Auckland.
  await page.clock.setFixedTime(new Date("2026-12-19T12:00:00Z"));
  await withCities(page, [lisbon, auckland]);
  await page.goto("/compare");
  await expect(page.getByRole("heading", { name: "Saturday" })).toBeVisible();
  const row = (name: string) =>
    page.getByRole("main").getByRole("listitem").filter({ hasText: name });
  await expect(row("Auckland").getByText("Already Sun, Dec 20 there")).toBeVisible();
  await expect(row("Auckland").getByRole("button", { name: /Dec 20, 2026/ })).toBeVisible();
  await expect(row("Lisbon").getByRole("button", { name: /Dec 19, 2026/ })).toBeVisible();

  // The next day is the same date in both, as a link to it reads for anyone.
  await page.getByRole("button", { name: messages.forecast.nextDay }).click();
  await expect(page).toHaveURL(/date=2026-12-20/);
  await expect(row("Auckland").getByText("Already Sun, Dec 20 there")).toHaveCount(0);
  await expect(row("Auckland").getByRole("button", { name: /Dec 20, 2026/ })).toBeVisible();
  await expect(row("Lisbon").getByRole("button", { name: /Dec 20, 2026/ })).toBeVisible();
});

test("keeps the chosen days between visits, not days raised by a date", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon]);
  await page.goto("/city");
  const slider = page.getByRole("slider").filter({ visible: true });
  await expect(page.getByText("10d", { exact: true })).toBeVisible();
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("8d", { exact: true })).toBeVisible();

  await page.goto("/compare?date=2026-12-31");
  await expect(page.getByText("13d", { exact: true })).toBeVisible();
  await page.goto("/compare");
  await expect(page.getByText("8d", { exact: true })).toBeVisible();
});

test("shows the same cities in every view", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon]);
  await page.goto("/city");
  await expect(page.getByRole("heading", { name: "Lisbon", level: 1 })).toBeVisible();

  // A view's link changes the page only once the next one is ready, and until then the panel
  // and its links are the old page's, so each switch waits for the address.
  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await addCity(page, "Oslo", "Add Oslo, Norway");
  await expect(page.getByText("2 locations on the same day")).toBeVisible();

  await page.getByRole("link", { name: messages.views.city }).click();
  // The city just added is the one shown alone.
  await expect(page).toHaveURL(/\/city\?city=59\.91273-10\.74609$/);
  await expect(page.getByRole("heading", { name: "Oslo", level: 1 })).toBeVisible();
  await expect(desktop(page).getByRole("button", { name: /^Oslo/ })).toBeVisible();
  await expect(desktop(page).getByText("2 locations")).toBeVisible();

  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  // The panel lists Oslo on every view; its forecast's row is the comparison's own.
  await expect(
    page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ hasText: "Oslo" })
      .getByText("Slight snow")
      .first(),
  ).toBeVisible();
});

test("carries the day, the days and the city between Compare and Single city", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  await page.goto("/compare?date=2026-12-20&days=5");
  await expect(page.getByRole("heading", { name: "Sunday" })).toBeVisible();
  await expect(page.getByText("5d", { exact: true })).toBeVisible();
  await desktop(page).getByRole("button", { name: /^Oslo/ }).click();
  await expect(page).toHaveURL(/city=59\.91273-10\.74609/);

  await page.getByRole("link", { name: messages.views.city }).click();
  await expect(page).toHaveURL(/\/city\?date=2026-12-20&days=5&city=59\.91273-10\.74609$/);
  await expect(page.getByRole("heading", { name: "Oslo", level: 1 })).toBeVisible();
  await expect(page.getByText("5d", { exact: true }).filter({ visible: true })).toBeVisible();

  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-20&days=5&city=59\.91273-10\.74609$/);
  await expect(page.getByRole("heading", { name: "Sunday" })).toBeVisible();
});

test("offers a retry when the forecast fails", async ({ page }) => {
  await fakeOpenMeteo(page, { failForecasts: true });
  await withCities(page, [lisbon]);
  await page.goto("/city");
  await expect(page.getByText(messages.forecast.loadFailed)).toBeVisible();

  await page.unrouteAll({ behavior: "wait" });
  await fakeOpenMeteo(page);
  await page.getByRole("button", { name: messages.forecast.retry }).click();
  await expect(page.getByRole("button", { name: /^Details for/ })).toHaveCount(4);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("manages cities from the side panel", async ({ page }) => {
    await fakeOpenMeteo(page);
    await page.goto("/compare");
    await expect(desktop(page)).toBeHidden();
    await page.getByRole("button", { name: messages.cities.open }).click();
    const panel = page.getByRole("dialog", { name: messages.cities.title });
    await panel.getByRole("searchbox", { name: messages.cities.search }).fill("Lisbon");
    await panel.getByRole("button", { name: "Add Lisbon, Portugal" }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByText("1 location on the same day")).toBeVisible();
    await expect(page.getByText("Clear").first()).toBeVisible();
  });
});

/** Lisbon's first day with freezing rain in the morning, hail at midday and 70 km/h gusts in the
 * afternoon. */
async function withRoughLisbon(page: Page) {
  const body = JSON.parse(
    readFileSync(new URL("./fixtures/forecast-lisbon.json", import.meta.url), "utf8"),
  );
  body.hourly.weather_code[6] = 66;
  body.hourly.weather_code[10] = 96;
  body.hourly.wind_gusts_10m[14] = 70;
  await page.route("https://*.open-meteo.com/v1/forecast?*", (route) => {
    const latitude = new URL(route.request().url()).searchParams.get("latitude");
    return latitude === lisbon.latitude.toFixed(4)
      ? route.fulfill({ json: body })
      : route.fallback();
  });
}

test("tags ice, hail and strong wind on a full card that still fits at 320, 390 and 1280 px", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await withRoughLisbon(page);
  await withCities(page, [lisbon]);
  for (const width of [320, 390, 1280]) {
    await test.step(`at ${width} px`, async () => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/compare");
      const card = page
        .getByRole("button", { name: "Details for Lisbon on Dec 19, 2026" })
        .locator("..");
      await expect(card.getByText("Morning")).toBeVisible();
      for (const tag of [messages.day.ice, messages.day.hail, messages.day.strongWind]) {
        // The header's tag comes first; "Wind" also labels each period's wind for screen readers.
        await expect(card.getByText(tag, { exact: true }).first()).toBeVisible();
      }
      const overflowing = await card.evaluate((element) => {
        const edge = element.getBoundingClientRect().right;
        return [...element.querySelectorAll("*")].filter(
          (each) => each.getBoundingClientRect().right > edge + 0.5,
        ).length;
      });
      expect(overflowing).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    });
  }
});
