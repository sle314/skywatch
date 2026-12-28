import type { Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import {
  choose,
  daySections,
  moon,
  openSettings,
  routeCards,
  routeStatus,
  saveDialog,
  saveRoute,
  sharedTrip,
  stops,
  stopsRegion,
  summaryLine,
  trip,
  viewTab,
} from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

/** The place each day section's night is at, in order. */
async function nightNames(page: Page) {
  const lines = await stopsRegion(page)
    .getByText(/^Night in /)
    .allTextContents();
  return lines.map((line) => line.replace(/^Night in (.+?)(?: · leaves .*)?$/, "$1"));
}

async function openListAsRoute(page: Page, name: string) {
  await page.getByRole("link", { name: messages.views.lists }).click();
  await page.getByRole("button", { name: `Open ${name} as a route` }).click();
  await expect(page).toHaveURL(/\/\?from=/);
  return new URL(page.url()).searchParams;
}

test("saves the route as a city list, each place on the day it is reached", async ({ page }) => {
  // The towns along the fake route have no fixture of their own.
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  // Compare is visited first, so it is a page kept alive, hidden, when the list opens there.
  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page.getByText(messages.forecast.noCities)).toBeVisible();
  await page.getByRole("link", { name: messages.views.route }).click();
  await expect(stops(page)).toHaveCount(55);

  // Leaving Sat 10:00, the stops after midnight in Zagreb are reached on Sunday.
  await saveRoute(page);
  await saveDialog(page).getByRole("button", { name: trip.openInCompare }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-19$/);
  await expect(page.getByRole("heading", { name: "Saturday" })).toBeVisible();
  // The comparison's rows, each headed by its day; the side panel lists the places too.
  const rows = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: /Day \d+ · / }) });
  await expect(rows.first()).toContainText("Zagreb");
  await expect(rows.first().getByRole("heading", { name: /Day 1 · Sat, Dec 19/ })).toBeVisible();
  await expect(rows.nth(1)).toContainText("City 4");
  const lisbonRow = rows.filter({ hasText: "Lisbon" });
  await expect(lisbonRow.getByRole("heading", { name: /Day 2 · Sun, Dec 20/ })).toBeVisible();
  // Km marks are not places, so the gap's mark is left out.
  await expect(rows.filter({ hasText: "Km 255" })).toHaveCount(0);

  // The cities are that list, unchanged, so Save offers to update it but has nothing to.
  const aside = page.locator("aside").filter({ visible: true });
  await aside.getByRole("button", { name: messages.savedLists.saveButton }).click();
  const save = page.getByRole("dialog", { name: messages.savedLists.title });
  await expect(save.getByText("Opened from Zagreb → Lisbon")).toBeVisible();
  await expect(save.getByRole("button", { name: "Update “Zagreb → Lisbon”" })).toBeDisabled();
  await save.getByRole("link", { name: messages.savedLists.seeAll }).click();
  const card = page.getByRole("list", { name: messages.lists.cards }).getByRole("listitem");
  await expect(card.getByRole("heading", { name: "Zagreb → Lisbon" })).toBeVisible();
  await expect(card.getByText(/over 2 days · Zagreb → City 4 → .* → Lisbon$/)).toBeVisible();
});

test("opens an untimed route's list in Compare with nothing to update", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=none&drive=8`);
  await expect(stops(page)).toHaveCount(59);
  // Without a departure the days are numbered, each with its night and no times.
  await expect(daySections(page)).toHaveCount(4);
  await expect(daySections(page).nth(1)).toHaveAccessibleName("Day 2");
  await expect(
    daySections(page)
      .first()
      .getByText(/^Night in [^·]+$/),
  ).toBeVisible();
  await expect(stopsRegion(page)).not.toContainText("Leaves");
  await saveRoute(page);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Zagreb → Lisbon in Compare cities" }).click();
  await expect(page).toHaveURL(/\/compare$/);
  const aside = page.locator("aside").filter({ visible: true });
  await aside.getByRole("button", { name: messages.savedLists.saveButton }).click();
  const save = page.getByRole("dialog", { name: messages.savedLists.title });
  await expect(save.getByText("No changes since Zagreb → Lisbon was saved")).toBeVisible();
  // Saved as new, the trip takes the day shown as the list's first: still nothing to update.
  await save.getByLabel(messages.savedLists.saveAsNew).fill("Untimed");
  await save.getByRole("button", { name: messages.savedLists.save }).click();
  await expect(save.getByText("Opened from Untimed")).toBeVisible();
  await expect(save.getByRole("button", { name: "Update “Untimed”" })).toBeDisabled();
});

test("opens a route saved 12 days ahead on its departure date", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-31T10%3A00`);
  await expect(stops(page)).toHaveCount(55);
  await saveRoute(page);
  // The same name again is refused, as in the saved lists.
  await saveDialog(page).getByRole("button", { name: messages.savedLists.save }).click();
  await expect(saveDialog(page).getByRole("alert")).toHaveText(messages.savedLists.duplicate);

  // The list saved first still opens, on its first day rather than today.
  await saveDialog(page).getByRole("button", { name: trip.openInCompare }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-31$/);
  await expect(page.getByRole("heading", { name: "Thursday" })).toBeVisible();
  const lisbonRow = page.getByRole("main").getByRole("listitem").filter({ hasText: "Lisbon" });
  await expect(lisbonRow.getByRole("heading", { name: /Day 2 · Fri, Jan 1/ })).toBeVisible();
});

test("opens a saved route's list as the same route", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-21T10%3A00&drive=8&leave=%2C07%3A00&spacing=75`);
  await expect(summaryLine(page)).toContainText("a town every 75 km");
  const nights = await nightNames(page);
  expect(nights.length).toBeGreaterThan(0);
  await page.getByRole("button", { name: trip.saveList }).click();
  await expect(saveDialog(page).getByText(trip.saveListSettings)).toBeVisible();
  await saveDialog(page).getByRole("button", { name: messages.savedLists.save }).click();
  await expect(saveDialog(page).getByText("Saved Zagreb → Lisbon")).toBeVisible();
  await page.keyboard.press("Escape");
  // A destination picked but not searched is replaced too, though the list ends at Lisbon again.
  await openSettings(page);
  await page.getByRole("button", { name: "Clear Lisbon" }).click();
  await choose(page, trip.endSearch, "Oslo", "Choose Oslo, Norway");

  const address = await openListAsRoute(page, "Zagreb → Lisbon");
  expect(address.get("to")).toMatch(/^Lisbon,/);
  expect(address.get("via")).toBeNull();
  expect(address.get("depart")).toBe("2026-12-21T10:00");
  expect(address.get("drive")).toBe("8");
  expect(address.get("leave")).toBe(",07:00");
  expect(address.get("spacing")).toBe("75");
  // The trip opened folds once found, though the form was open over the same places.
  await expect(summaryLine(page)).toHaveText(
    "Zagreb → Lisbon · Mon, Dec 21, 10:00 · 8 h a day · a town every 75 km",
  );
  expect(await nightNames(page)).toEqual(nights);
  const settings = await openSettings(page);
  await expect(settings.getByText("Lisbon, Portugal")).toBeVisible();
  await expect(settings.getByText("Oslo, Norway")).toHaveCount(0);
});

test("keeps the places a saved route passes, and its nights after them", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(
    `${sharedTrip}&depart=2026-12-21T10%3A00&via=Oslo%2CNorway%2C59.91273%2C10.74609&via=Lyon%2CFrance%2C45.74846%2C4.84671`,
  );
  await expect(routeCards(page)).toHaveCount(1);
  // A night near the end: past both places to pass, on the third stretch.
  await page.getByRole("button", { name: moon }).last().click();
  await expect(page).toHaveURL(/night=[^&]*%2C3(&|$)/);
  const nights = new URL(page.url()).searchParams.getAll("night");
  await saveRoute(page);
  await page.keyboard.press("Escape");
  await page.goto("/compare");

  const address = await openListAsRoute(page, "Zagreb → Lisbon");
  expect(address.getAll("via").map((via) => via.split(",")[0])).toEqual(["Oslo", "Lyon"]);
  expect(address.getAll("night")).toEqual(nights);
});

test("ticks the weather a saved route was ticked with", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00&drive=8`);
  const highlights = page.getByRole("group", { name: trip.highlightLegend, exact: true });
  const box = (name: string) => highlights.getByRole("checkbox", { name, exact: true });
  await box(trip.highlight.rain).check();
  await box(trip.highlight.fog).check();
  await saveRoute(page);
  await page.keyboard.press("Escape");
  await box(trip.highlight.rain).uncheck();
  await box(trip.highlight.fog).uncheck();
  // Saved with none ticked: opening it leaves the ticks alone.
  await page.getByRole("button", { name: trip.saveList }).click();
  // Tied to the list just saved, the field is "Save as new" now.
  await saveDialog(page).getByRole("textbox").fill("No ticks");
  await saveDialog(page).getByRole("button", { name: messages.savedLists.save }).click();
  await expect(saveDialog(page).getByText("Saved No ticks")).toBeVisible();
  await page.keyboard.press("Escape");

  await openListAsRoute(page, "Zagreb → Lisbon");
  await expect(box(trip.highlight.rain)).toBeChecked();
  await expect(box(trip.highlight.fog)).toBeChecked();
  await box(trip.highlight.fog).uncheck();
  await openListAsRoute(page, "No ticks");
  await expect(box(trip.highlight.rain)).toBeChecked();
  await expect(box(trip.highlight.fog)).not.toBeChecked();
});

test("opens a saved route edited since from its places, keeping what doesn't depend on them", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(
    `${sharedTrip}&depart=2026-12-21T10%3A00&drive=8&via=Oslo%2CNorway%2C59.91273%2C10.74609`,
  );
  await expect(routeCards(page)).toHaveCount(1);
  await saveRoute(page);
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: messages.views.lists }).click();
  await page.getByRole("button", { name: "Edit Zagreb → Lisbon" }).click();
  const lisbonDay = page.getByRole("combobox", { name: "Visit Lisbon on", exact: true });
  await expect(lisbonDay).toHaveValue("3");
  await lisbonDay.selectOption("4");
  await page.getByRole("button", { name: messages.lists.saveChanges }).click();
  await expect(page).toHaveURL(/\/lists$/);

  await page.getByRole("button", { name: "Open Zagreb → Lisbon as a route" }).click();
  await expect(page).toHaveURL(/\/\?from=Zagreb/);
  const address = new URL(page.url()).searchParams;
  expect(address.getAll("via").map((via) => via.split(",")[0])).toEqual(["Oslo"]);
  expect(address.get("drive")).toBe("8");
  expect(address.get("route")).toBeNull();
  expect(address.get("depart")).toBe("2026-12-21T10:00");
  // Its days now end where the edited list's do: the day before Lisbon's ends at a night.
  expect(address.getAll("night").length).toBeGreaterThan(0);
});

test.describe("updating the list a route came from", () => {
  const routeTrip = `${sharedTrip}&depart=2026-12-21T10%3A00&drive=8`;
  const update = (page: Page) =>
    saveDialog(page).getByRole("button", { name: "Update “Zagreb → Lisbon”" });

  async function changeHours(page: Page, hours: string) {
    // Exact: the Lists page, kept hidden, has its own "Edit …" buttons.
    await page.getByRole("button", { name: trip.editTrip, exact: true }).click();
    const settings = page.getByRole("region", { name: trip.settings });
    await settings.getByRole("textbox", { name: "Hours driven on day 1" }).fill(hours);
    await expect(page).toHaveURL(new RegExp(`drive=${hours}(&|$)`));
  }

  test("updates the list a route was opened from with its new settings", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
    await fakeRouteApi(page);
    await page.goto(routeTrip);
    await expect(routeCards(page)).toHaveCount(2);
    await saveRoute(page);
    await page.keyboard.press("Escape");
    await openListAsRoute(page, "Zagreb → Lisbon");
    await page.getByRole("button", { name: trip.saveList }).click();
    await expect(saveDialog(page).getByText("Opened from Zagreb → Lisbon")).toBeVisible();
    await expect(update(page)).toBeDisabled();
    await expect(update(page)).toHaveAccessibleDescription(
      "No changes since Zagreb → Lisbon was saved",
    );
    await page.keyboard.press("Escape");

    await changeHours(page, "4");
    await page.getByRole("button", { name: trip.saveList }).click();
    await expect(update(page)).not.toHaveAttribute("aria-describedby");
    await update(page).click();
    await expect(saveDialog(page).getByText("Updated Zagreb → Lisbon")).toBeVisible();
    await expect(update(page)).toBeDisabled();
    // Turned off while it saved and after, the button keeps the focus.
    await expect(update(page)).toBeFocused();
    await page.keyboard.press("Escape");

    const address = await openListAsRoute(page, "Zagreb → Lisbon");
    expect(address.get("drive")).toBe("4");

    // New trip forgets the list the route came from.
    await openSettings(page);
    await page.getByRole("button", { name: trip.newTrip }).click();
    await page.goto(`${sharedTrip}&drive=6`);
    await page.getByRole("button", { name: trip.saveList }).click();
    await expect(saveDialog(page).getByLabel(messages.savedLists.name)).toHaveValue(
      "Zagreb → Lisbon",
    );
    await expect(update(page)).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Nor is a link to other places opened in this tab the list's route, between the same ends.
    await openListAsRoute(page, "Zagreb → Lisbon");
    await page.goto(`${sharedTrip}&via=Oslo%2CNorway%2C59.91273%2C10.74609`);
    await expect(routeCards(page)).toHaveCount(1);
    await page.getByRole("button", { name: trip.saveList }).click();
    const save = saveDialog(page).getByRole("button", { name: messages.savedLists.save });
    await expect(save).toBeEnabled();
    await expect(update(page)).toHaveCount(0);
  });

  test("offers to update a route's list just saved", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
    await fakeRouteApi(page);
    await page.goto(routeTrip);
    await expect(routeCards(page)).toHaveCount(2);
    await saveRoute(page);
    await page.keyboard.press("Escape");
    await changeHours(page, "4");
    await page.getByRole("button", { name: trip.saveList }).click();
    await expect(update(page)).toBeEnabled();
  });

  test("says why a list deleted elsewhere can't be updated, focus kept", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
    await fakeRouteApi(page);
    await page.goto(routeTrip);
    await expect(routeCards(page)).toHaveCount(2);
    await saveRoute(page);
    await page.keyboard.press("Escape");
    await changeHours(page, "4");
    await page.getByRole("button", { name: trip.saveList }).click();
    await expect(update(page)).toBeEnabled();
    // As another tab deleting it would.
    await page.evaluate(() => localStorage.setItem("weather-saved-city-lists", "[]"));
    await update(page).click();
    await expect(update(page)).toBeDisabled();
    await expect(update(page)).toHaveAccessibleDescription(messages.lists.gone);
    await expect(update(page)).toBeFocused();
  });

  test("asks before replacing a change made to the list since", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
    await fakeRouteApi(page);
    await page.goto(routeTrip);
    await expect(routeCards(page)).toHaveCount(2);
    await saveRoute(page);
    await page.keyboard.press("Escape");

    await page.getByRole("link", { name: messages.views.lists }).click();
    await page.getByRole("button", { name: "Edit Zagreb → Lisbon" }).click();
    const lisbonDay = page.getByRole("combobox", { name: "Visit Lisbon on", exact: true });
    await lisbonDay.selectOption("4");
    await page.getByRole("button", { name: messages.lists.saveChanges }).click();
    await expect(page).toHaveURL(/\/lists$/);

    await page.getByRole("link", { name: messages.views.route }).click();
    await changeHours(page, "4");
    await page.getByRole("button", { name: trip.saveList }).click();
    await expect(
      saveDialog(page).getByText("Zagreb → Lisbon was changed since you opened it"),
    ).toBeVisible();
    page.once("dialog", (dialog) => dialog.dismiss());
    await update(page).click();
    await expect(saveDialog(page).getByText("Updated Zagreb → Lisbon")).toHaveCount(0);
    page.once("dialog", (dialog) => dialog.accept());
    await update(page).click();
    await expect(saveDialog(page).getByText("Updated Zagreb → Lisbon")).toBeVisible();
  });
});

test("compares the route's towns in its Compare tab from the route's forecast, keeping the day across tabs", async ({
  page,
}) => {
  const calls = await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  // Two days after the fixed clock's today, so the stepper must open on the departure's day.
  await page.goto(`${sharedTrip}&depart=2026-12-21T10%3A00`);
  await expect(stops(page)).toHaveCount(55);
  await expect.poll(() => calls.routeForecasts.length).toBeGreaterThan(0);
  await expect(routeStatus(page)).not.toContainText(trip.loadingForecast);
  const asked = calls.forecasts;
  await viewTab(page, trip.tabCompare).click();
  await expect(page).toHaveURL(/[?&]view=compare/);
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("heading", { name: "Monday" })).toBeVisible();
  const rows = panel
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: /Day \d+ · / }) });
  await expect(rows.first()).toContainText("Zagreb");
  await expect(rows.first().getByRole("heading", { name: /Day 1 · Mon, Dec 21/ })).toBeVisible();
  const lisbonRow = rows.filter({ hasText: "Lisbon" });
  await expect(lisbonRow.getByRole("heading", { name: /Day 2 · Tue, Dec 22/ })).toBeVisible();
  await expect(rows.filter({ hasText: "Km 255" })).toHaveCount(0);
  // The cards come from the route's forecast, humidity included.
  await expect(rows.first().getByText("80%").first()).toBeVisible();
  const previous = panel.getByRole("button", { name: messages.forecast.previousDay });
  const next = panel.getByRole("button", { name: messages.forecast.nextDay });
  // Each town already shows its own day of the trip, so there is nothing to step to.
  await expect(previous).toBeDisabled();
  await expect(next).toBeDisabled();

  await panel.getByRole("button", { name: messages.forecast.sameDay }).click();
  await expect(panel.getByRole("heading", { name: "Monday" })).toBeVisible();
  await next.click();
  await expect(panel.getByRole("heading", { name: "Tuesday" })).toBeVisible();
  // The trip's days only.
  await expect(next).toBeDisabled();
  await viewTab(page, trip.tabDays).click();
  await expect(stops(page)).toHaveCount(55);
  await viewTab(page, trip.tabCompare).click();
  await expect(page.getByRole("tabpanel").getByRole("heading", { name: "Tuesday" })).toBeVisible();
  // Nothing asked beyond the route's own forecast, not even that again.
  expect(calls.forecasts).toBe(asked);
});
