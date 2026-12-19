import { expect, type Page, test } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { fakeOpenMeteo, lisbon, oslo, withCities } from "./open-meteo";

const desktop = (page: Page) => page.locator("aside");

async function addCity(page: Page, query: string, label: string) {
  await page.getByRole("searchbox", { name: messages.cities.search }).first().fill(query);
  await page.getByRole("button", { name: label }).click();
}

test("compares added cities day by day", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: messages.forecast.compareTitle })).toBeVisible();
  await expect(page.getByText(messages.forecast.noCities)).toBeVisible();

  await addCity(page, "Lisbon", "Add Lisbon, Portugal");
  await addCity(page, "Oslo", "Add Oslo, Norway");
  await expect(page.getByText("Compare 2 locations on the same day")).toBeVisible();

  const rows = page.getByRole("main").getByRole("listitem");
  await expect(page.getByRole("heading", { name: "Saturday" })).toBeVisible();
  await expect(rows.filter({ hasText: "Lisbon" }).getByText("Clear").first()).toBeVisible();
  await expect(rows.filter({ hasText: "Oslo" }).getByText("Slight snow").first()).toBeVisible();

  await page.getByRole("button", { name: messages.forecast.nextDay }).click();
  await expect(page.getByRole("heading", { name: "Sunday" })).toBeVisible();
  await expect(page).toHaveURL(/\?date=2026-12-20$/);
  await expect(rows.filter({ hasText: "Lisbon" }).getByText("Slight rain").first()).toBeVisible();

  // The fixtures hold four days, so the fifth has none.
  for (let step = 0; step < 3; step++) {
    await page.getByRole("button", { name: messages.forecast.nextDay }).click();
  }
  await expect(page.getByText(messages.forecast.noDataForDate)).toHaveCount(2);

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

test("reorders, reverses and removes cities", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  await page.goto("/");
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

test("saves, loads, updates and deletes a city list", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withCities(page, [lisbon, oslo]);
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/");

  await desktop(page).getByRole("button", { name: messages.savedLists.open }).click();
  const dialog = page.getByRole("dialog", { name: messages.savedLists.title });
  await dialog.getByLabel(messages.savedLists.name).fill("Trip");
  await dialog.getByRole("button", { name: messages.savedLists.save }).click();
  await expect(dialog.getByText("Saved Trip")).toBeVisible();
  await expect(dialog.getByText("2 locations · Lisbon → Oslo")).toBeVisible();

  await dialog.getByLabel(messages.savedLists.name).fill("trip");
  await dialog.getByRole("button", { name: messages.savedLists.save }).click();
  await expect(dialog.getByText(messages.savedLists.duplicate)).toBeVisible();
  await dialog.getByRole("button", { name: messages.savedLists.close }).click();

  await desktop(page).getByRole("button", { name: "Remove Lisbon" }).click();
  await expect(desktop(page).getByText("1 location")).toBeVisible();

  await desktop(page).getByRole("button", { name: messages.savedLists.open }).click();
  await dialog.getByRole("button", { name: "Load Trip" }).click();
  await expect(dialog).toBeHidden();
  await expect(desktop(page).getByText("2 locations")).toBeVisible();

  await desktop(page).getByRole("button", { name: "Remove Oslo" }).click();
  await desktop(page).getByRole("button", { name: messages.savedLists.open }).click();
  await dialog.getByRole("button", { name: "Update Trip" }).click();
  await expect(dialog.getByText("Updated Trip")).toBeVisible();
  await expect(dialog.getByText("1 location · Lisbon")).toBeVisible();

  await dialog.getByRole("button", { name: "Delete Trip" }).click();
  await expect(dialog.getByText("Deleted Trip")).toBeVisible();
  await expect(dialog.getByText(messages.savedLists.empty)).toBeVisible();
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
    await page.goto("/");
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
