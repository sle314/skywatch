import type { Locator, Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { SHUT_GRACE_MS } from "../src/shared/open-picker";
import { allForecastDays, routePlacesPerRequest } from "../src/weather/open-meteo.helpers";
import { expect, flushAndClose, test } from "./csp";
import { clearThenRain, fakeOpenMeteo, lisbon, withCities } from "./open-meteo";
import { type PickerSupport, stubPicker } from "./pickers";
import { fakeRouteApi } from "./routes-api";

const trip = messages.trip;
const sharedTrip =
  "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333";

async function choose(page: Page, field: string, query: string, label: string) {
  await page.getByRole("searchbox", { name: field }).fill(query);
  await page.getByRole("button", { name: label }).click();
}

const spacingValue = (page: Page, text: string) =>
  page.getByRole("region", { name: trip.settings }).getByText(text, { exact: true });

/** The line the settings fold into once the routes are found. */
const summaryLine = (page: Page) => page.getByRole("main").getByText(/ · a town every \d+ km$/);

/** Opens the settings folded once the routes are found, answering their region. */
async function openSettings(page: Page) {
  await page.getByRole("button", { name: trip.editTrip }).click();
  return page.getByRole("region", { name: trip.settings });
}

const saveDialog = (page: Page) => page.getByRole("dialog", { name: trip.saveListTitle });

const routeCards = (page: Page) =>
  page.getByRole("list", { name: trip.routes, exact: true }).getByRole("button");

const stopsRegion = (page: Page) => page.getByRole("region", { name: trip.stops });

/** Every row of every day, a night's stop counted again as the next day's first (not the
 * links to places to stay under a night). */
const stops = (page: Page) =>
  stopsRegion(page)
    .getByRole("list", { name: /^(Along the way|Day \d+ stops)$/ })
    .getByRole("listitem");

/** A stop row's moon, which chooses its night; every row also holds its town's button. */
const moon = /^Spend a night at /;

/** The sections of a trip of more than one day; one day has none. */
const daySections = (page: Page) => stopsRegion(page).getByRole("region");

test("finds routes and shows the weather at each town on the way", async ({ page }) => {
  const openMeteo = await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: trip.title, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: messages.views.route })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const find = page.getByRole("button", { name: trip.find });
  await expect(find).toBeDisabled();

  await choose(page, trip.startSearch, "Zagreb", "Choose Zagreb, Croatia");
  await choose(page, trip.endSearch, "Lisbon", "Choose Lisbon, Portugal");
  await expect(page.getByText("Zagreb, Croatia")).toBeVisible();
  expect(calls.routes).toBe(0);
  await find.click();

  const cards = routeCards(page);
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toHaveAttribute("aria-pressed", "true");
  await expect(cards.first()).toContainText("2,693 km");
  await expect(cards.first()).toContainText("25 h 40 min");
  await expect(cards.first()).toContainText("Via A1");
  const countries = "Croatia → Slovenia → Italy → France → Spain → Portugal";
  await expect(cards.first()).toContainText(countries);
  // Cut short to fit the chip, the whole text is in its name and its tooltip.
  await expect(cards.first()).toHaveAccessibleName(new RegExp(countries));
  await expect(cards.first().getByTitle(countries)).toBeVisible();
  await expect(cards.nth(1)).toContainText("Via A26");
  await expect(page).toHaveURL(/from=Zagreb.*to=Lisbon.*depart=2026-12-19T10%3A00/);

  // Leaving at 10:00, about every 50 km: the start, 53 places on the way, the end.
  await expect(stops(page)).toHaveCount(55);
  const start = stops(page).first();
  await expect(start).toContainText("Sat, Dec 19");
  await expect(start).toContainText("10:00");
  await expect(start).toContainText("Zagreb");
  await expect(start).toContainText("Clear");
  // The city 5 km past the first mark wins over the town on it, and the next stops follow it.
  await expect(stops(page).nth(1)).toContainText("City 4");
  await expect(stops(page).nth(1)).toContainText("Croatia");
  await expect(stops(page).nth(1)).toContainText("55 km");
  await expect(stops(page).nth(2)).toContainText("City 8");
  // Where no town is near the mark, the mark itself.
  await expect(stops(page).nth(5)).toContainText("Km 255");
  // The day is named at the first stop reached on it.
  await expect(stops(page).filter({ hasText: "Sun, Dec 20" })).toHaveCount(1);
  const end = stops(page).last();
  await expect(end).toContainText("11:40");
  await expect(end).toContainText("Lisbon");
  await expect(end).toContainText("2,693 km");
  await expect(page.getByRole("link", { name: "GeoNames" })).toHaveAttribute(
    "href",
    "https://www.geonames.org/",
  );

  await cards.nth(1).click();
  await expect(cards.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/route=1/);
  await expect(stops(page).last()).toContainText("2,811 km");

  await openSettings(page);
  const spacing = page.getByRole("slider", { name: trip.spacing });
  await spacing.focus();
  await page.keyboard.press("End");
  await expect(spacingValue(page, "200 km")).toBeVisible();
  await expect(page).toHaveURL(/spacing=200/);
  await expect(stops(page)).toHaveCount(14);

  await page.keyboard.press("Home");
  await expect(spacingValue(page, "25 km")).toBeVisible();
  await expect(stops(page)).toHaveCount(113);
  await expect(stops(page).first()).toContainText("Clear");
  const forecastRequests = openMeteo.forecasts;

  // Back to a route and spacing already seen: nothing is asked again, the forecast neither.
  await page.keyboard.press("ArrowRight");
  await expect(spacingValue(page, "50 km")).toBeVisible();
  await cards.first().click();
  await expect(stops(page)).toHaveCount(55);
  await expect(stops(page).first()).toContainText("Clear");
  expect(calls).toMatchObject({ routes: 1, towns: 4 });
  expect(openMeteo.forecasts).toBe(forecastRequests);
});

test("folds the settings into one line once routes are found", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto("/");
  const settings = page.getByRole("region", { name: trip.settings });
  const edit = page.getByRole("button", { name: trip.editTrip });
  await expect(settings).toBeVisible();
  await expect(edit).toHaveCount(0);

  await choose(page, trip.startSearch, "Zagreb", "Choose Zagreb, Croatia");
  await choose(page, trip.endSearch, "Lisbon", "Choose Lisbon, Portugal");
  await page.getByRole("button", { name: trip.find }).click();
  await expect(summaryLine(page)).toHaveText(
    "Zagreb → Lisbon · Sat, Dec 19, 10:00 · Non-stop · a town every 50 km",
  );
  await expect(settings).toHaveCount(0);
  await expect(edit).toHaveAttribute("aria-expanded", "false");
  // The fold hid Find, which had focus, so focus is on Edit, where the form was.
  await expect(edit).toBeFocused();

  await edit.click();
  // One name, its state told by aria-expanded alone.
  await expect(edit).toHaveAttribute("aria-expanded", "true");
  await expect(edit).toBeFocused();
  await expect(settings).toBeVisible();
  // A setting changed stays open to change more, the line following the address.
  await page.getByRole("slider", { name: trip.spacing }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/spacing=100/);
  await expect(settings).toBeVisible();
  await expect(summaryLine(page)).toHaveText(/ · a town every 100 km$/);
  // Find with the same places folds it again.
  await page.getByRole("button", { name: trip.find }).click();
  await expect(settings).toHaveCount(0);
  await expect(edit).toBeFocused();
});

test("keeps places chosen but not searched in an open form across a reload", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(routeCards(page)).toHaveCount(2);
  const settings = await openSettings(page);
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");

  await page.reload();
  await expect(routeCards(page)).toHaveCount(2);
  // The old routes show, the form stays open with the place to search, and the line says so.
  await expect(settings).toBeVisible();
  await expect(settings).toContainText("Oslo, Norway");
  await expect(page.getByRole("button", { name: trip.find })).toBeEnabled();
  const edit = page.getByRole("button", { name: trip.editTrip });
  await edit.click();
  await expect(settings).toHaveCount(0);
  await expect(page.getByRole("main").getByText(/ · changes not searched yet$/)).toBeVisible();
});

/** The places to pass listed in the form, in order. */
const viaChips = (page: Page) => page.getByRole("list", { name: trip.via }).getByRole("listitem");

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

const pointNames = (points: { latitude: number; longitude: number }[]) =>
  points.map(
    ({ latitude, longitude }) => PLACES[`${Math.round(latitude)},${Math.round(longitude)}`] ?? "?",
  );

test("passes several places in order, and drops one removed", async ({ page }) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(routeCards(page)).toHaveCount(2);
  await openSettings(page);
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await expect(page.getByRole("searchbox", { name: trip.viaSearch })).toBeFocused();
  await choose(page, trip.viaSearch, "Lyon", "Choose Lyon, France");
  await expect(viaChips(page)).toHaveText([/Oslo, Norway/, /Lyon, France/]);
  await page.getByRole("button", { name: trip.find }).click();

  await expect(routeCards(page)).toHaveCount(1);
  expect(pointNames(calls.bodies.at(-1) ?? [])).toEqual(["Zagreb", "Oslo", "Lyon", "Lisbon"]);
  const address = new URL(page.url()).searchParams;
  expect(address.getAll("via").map((via) => via.split(",")[0])).toEqual(["Oslo", "Lyon"]);
  const names = await stops(page).allTextContents();
  const at = (name: string) => names.findIndex((text) => text.includes(name));
  expect(at("Oslo")).toBeGreaterThan(0);
  expect(at("Lyon")).toBeGreaterThan(at("Oslo"));

  await openSettings(page);
  await page.getByRole("button", { name: "Remove Oslo" }).click();
  await expect(viaChips(page)).toHaveText([/Lyon, France/]);
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).not.toHaveURL(/via=Oslo/);
  expect(new URL(page.url()).searchParams.getAll("via")).toHaveLength(1);
  expect(pointNames(calls.bodies.at(-1) ?? [])).toEqual(["Zagreb", "Lyon", "Lisbon"]);
});

test("reorders and removes places to pass from the keyboard, focus following", async ({ page }) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(
    `${sharedTrip}&via=Oslo%2CNorway%2C59.91273%2C10.74609&via=Lyon%2CFrance%2C45.74846%2C4.84671`,
  );
  await expect(routeCards(page)).toHaveCount(1);
  await openSettings(page);
  await choose(page, trip.viaSearch, "Zag", "Choose Zagreb, Croatia");
  await expect(viaChips(page)).toHaveText([/Oslo/, /Lyon/, /Zagreb/]);
  await expect(page.getByRole("status").filter({ hasText: "Zagreb added, 3 of 3" })).toBeAttached();
  // Oslo, first, has no Move up; Lyon's Move up comes after Oslo's Remove.
  await expect(page.getByRole("button", { name: "Move Oslo up" })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove Oslo" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Move Lyon up" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(viaChips(page)).toHaveText([/Lyon/, /Oslo/, /Zagreb/]);
  // At the top Lyon has no Move up, so focus goes to its Move down.
  await expect(page.getByRole("button", { name: "Move Lyon down" })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Lyon moved to 1 of 3" })).toBeAttached();
  await page.keyboard.press("Enter");
  await expect(viaChips(page)).toHaveText([/Oslo/, /Lyon/, /Zagreb/]);
  await expect(page.getByRole("button", { name: "Move Lyon down" })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Lyon moved to 2 of 3" })).toBeAttached();

  await page.getByRole("button", { name: "Remove Lyon" }).focus();
  await page.keyboard.press("Enter");
  await expect(viaChips(page)).toHaveText([/Oslo/, /Zagreb/]);
  await expect(page.getByRole("button", { name: "Remove Zagreb" })).toBeFocused();
  const status = page.getByRole("status").filter({ hasText: "Lyon removed" });
  await expect(status).toBeAttached();
  // Every text the status shows from here, to tell a repeated one is said again.
  await status.evaluate((element) => {
    const said: string[] = [];
    new MutationObserver(() => said.push(element.textContent ?? "")).observe(element, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    Object.assign(window, { said });
  });
  await page.getByRole("button", { name: "Remove Zagreb" }).click();
  await expect(page.getByRole("button", { name: "Remove Oslo" })).toBeFocused();
  await page.getByRole("button", { name: "Remove Oslo" }).click();
  await expect(page.getByRole("searchbox", { name: trip.viaSearch })).toBeFocused();

  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await page.getByRole("button", { name: "Remove Oslo" }).first().click();
  await page.getByRole("button", { name: "Remove Oslo" }).click();
  await expect(viaChips(page)).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { said: string[] }).said.filter(Boolean)))
    .toEqual([
      "Zagreb removed",
      "Oslo removed",
      "Oslo added, 1 of 1",
      "Oslo added, 2 of 2",
      "Oslo removed",
      "Oslo removed",
    ]);

  await choose(page, trip.viaSearch, "Lyon", "Choose Lyon, France");
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await page.getByRole("button", { name: "Move Oslo up" }).click();
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(/via=Oslo.*via=Lyon/);
  expect(pointNames(calls.bodies.at(-1) ?? [])).toEqual(["Zagreb", "Oslo", "Lyon", "Lisbon"]);
});

test("warns past 5 places to pass, still finding the route through them all", async ({ page }) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(routeCards(page)).toHaveCount(2);
  await openSettings(page);
  const warning = page.getByRole("status").filter({ hasText: trip.viasComplicated });
  const vias: [string, string][] = [
    ["Oslo", "Choose Oslo, Norway"],
    ["Lyon", "Choose Lyon, France"],
    ["Mil", "Choose Milan, Italy"],
    ["Vie", "Choose Vienna, Austria"],
    ["Mun", "Choose Munich, Germany"],
  ];
  for (const [query, label] of vias) await choose(page, trip.viaSearch, query, label);
  await expect(viaChips(page)).toHaveCount(5);
  await expect(warning).toHaveCount(0);
  // The live region waits, empty, so the note is announced as it fills it.
  const search = page.getByRole("searchbox", { name: trip.viaSearch });
  const region = page.locator(`[id="${await search.getAttribute("aria-describedby")}"]`);
  await expect(region).toHaveAttribute("role", "status");
  await expect(region).toBeEmpty();
  await choose(page, trip.viaSearch, "Ber", "Choose Bern, Switzerland");
  await expect(warning).toBeVisible();
  await expect(region).toHaveText(trip.viasComplicated);
  await expect(search).toHaveAccessibleDescription(trip.viasComplicated);

  await page.getByRole("button", { name: trip.find }).click();
  await expect(routeCards(page)).toHaveCount(1);
  expect(pointNames(calls.bodies.at(-1) ?? [])).toEqual([
    "Zagreb",
    "Oslo",
    "Lyon",
    "Milan",
    "Vienna",
    "Munich",
    "Bern",
    "Lisbon",
  ]);
});

test("passes the same place twice, removing one leaving the other", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await openSettings(page);
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await choose(page, trip.viaSearch, "Lyon", "Choose Lyon, France");
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await expect(viaChips(page)).toHaveText([/1.*Oslo/, /2.*Lyon/, /3.*Oslo/]);
  await page.getByRole("button", { name: "Remove Oslo" }).first().click();
  await expect(viaChips(page)).toHaveText([/1.*Lyon/, /2.*Oslo/]);
});

test("opens an old link with one place to pass as one chip", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&via=Oslo%2CNorway%2C59.91273%2C10.74609`);
  await expect(routeCards(page)).toHaveCount(1);
  await openSettings(page);
  await expect(viaChips(page)).toHaveText([/Oslo, Norway/]);
});

test("swaps the places to pass round with the ends", async ({ page }) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(
    `${sharedTrip}&via=Oslo%2CNorway%2C59.91273%2C10.74609&via=Lyon%2CFrance%2C45.74846%2C4.84671`,
  );
  await expect(routeCards(page)).toHaveCount(1);
  await openSettings(page);
  await page.getByRole("button", { name: trip.swap }).click();
  await expect(viaChips(page)).toHaveText([/Lyon, France/, /Oslo, Norway/]);
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(/from=Lisbon/);
  expect(pointNames(calls.bodies.at(-1) ?? [])).toEqual(["Lisbon", "Lyon", "Oslo", "Zagreb"]);
});

test("leaves the focus be when the route view shows again", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.getByRole("link", { name: messages.views.route }).click();
  const edit = page.getByRole("button", { name: trip.editTrip });
  await edit.focus();
  // Hidden with the view while it holds the focus, Edit hasn't left the page.
  await page.goBack();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.goForward();
  await expect(edit).toBeVisible();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await page.evaluate(() => [document.activeElement === document.body, scrollY])).toEqual([
    true,
    0,
  ]);
});

test("puts focus on the routes when Edit or a tool beside them goes with them", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  const hold = () => {};
  for (const name of [trip.editTrip, trip.adviseButton, trip.saveList, trip.wholeRoute]) {
    await page.unroute("**/api/routes", hold);
    await page.goto(sharedTrip);
    const control = page.getByRole("button", { name, exact: true });
    await control.focus();
    // Another trip's routes, held on their way, take the summary and the tools with the old ones.
    await page.route("**/api/routes", hold);
    await page.evaluate(() =>
      window.history.pushState(
        null,
        "",
        "/?from=Lisbon%2CPortugal%2C38.71667%2C-9.13333&to=Zagreb%2CCroatia%2C45.81444%2C15.97798",
      ),
    );
    await expect(page.getByRole("status").filter({ hasText: trip.findingRoutes })).toBeVisible();
    await expect(control).toHaveCount(0);
    await expect(page.getByRole("region", { name: trip.routes })).toBeFocused();
  }
});

test("keeps the settings open while searching and after a failed search", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("**/api/routes", async (route) => {
    await answered;
    await route.fallback();
  });
  await page.goto(sharedTrip);
  await expect(page.getByRole("status").filter({ hasText: trip.findingRoutes })).toBeVisible();
  const settings = page.getByRole("region", { name: trip.settings });
  await expect(settings).toBeVisible();
  // Entered while the search runs, the form stays open and focused once the routes are found.
  const via = page.getByRole("searchbox", { name: trip.viaSearch });
  await via.fill("Par");
  answer();
  await expect(summaryLine(page)).toBeVisible();
  await expect(routeCards(page)).toHaveCount(2);
  await expect(settings).toBeVisible();
  await expect(via).toBeFocused();
  await expect(via).toHaveValue("Par");
  await expect(page.getByRole("button", { name: trip.editTrip })).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  const failing = await page.context().newPage();
  await fakeOpenMeteo(failing);
  await fakeRouteApi(failing, { routesError: "notConfigured" });
  await failing.goto(sharedTrip);
  await expect(failing.getByRole("main").getByRole("alert")).toHaveText(trip.notConfigured);
  await expect(failing.getByRole("region", { name: trip.settings })).toBeVisible();
  await expect(failing.getByRole("button", { name: trip.editTrip })).toHaveCount(0);
});

test("a shared trip loads by itself, and says where the forecast ends", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  // The fixtures' forecast ends with 2026-12-22 (UTC).
  await page.goto(`${sharedTrip}&depart=2026-12-22T12%3A00`);
  await expect(routeCards(page)).toHaveCount(2);
  // Found by itself, the trip folds into its line; Edit shows the form as the link set it.
  await expect(page.getByRole("region", { name: trip.settings })).toHaveCount(0);
  await expect(summaryLine(page)).toHaveText(
    "Zagreb → Lisbon · Tue, Dec 22, 12:00 · Non-stop · a town every 50 km",
  );
  await openSettings(page);
  await expect(page.getByText("Zagreb, Croatia")).toBeVisible();
  await expect(page.getByLabel(trip.departure, { exact: true })).toHaveValue("2026-12-22T12:00");
  const start = stops(page).first();
  await expect(start).toContainText("Moderate rain");
  await expect(start).toContainText("2.4 mm");
  await expect(start).toContainText("85%");
  // From 18:00 UTC (19:00 here) the forecast's last hours give no chance of rain, as Open-Meteo
  // does on its last day: the rain shows, the chance doesn't.
  // A row's text runs its time into the place's name ("20:08City 68"), so no \b after it.
  const evening = stops(page)
    .filter({ hasText: /\b2[0-3]:\d{2}/ })
    .first();
  await expect(evening).toContainText("2.4 mm");
  await expect(evening).not.toContainText("%");
  await expect(stops(page).last()).toContainText(trip.beyond);
});

test("advises when to leave only when asked, and leaves then", async ({ page }) => {
  const openMeteo = await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  // Leaving Sun 12:00, the trip arrives on Monday in the fixture's rain.
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  await expect(stops(page).last()).toContainText("2.4 mm");
  const tripRequests = openMeteo.forecasts;
  const perRequest = routePlacesPerRequest(allForecastDays(Date.now()));
  const adviceRequests = Math.ceil((await stops(page).count()) / perRequest);

  const advice = page.getByRole("region", { name: trip.advice });
  const advise = page.getByRole("button", { name: trip.adviseButton });
  await expect(advise).toHaveAttribute("aria-expanded", "false");
  await expect(advice).toHaveCount(0);
  await advise.click();
  await expect(advise).toHaveAttribute("aria-expanded", "true");
  // Every Saturday departure arrives dry by Sunday 20:40 UTC; the first of them wins the tie.
  await expect(
    advice.getByText(
      /^Leaving Sat, Dec 19 at 10:00 gives the best weather on the way; your departure ranks \d+ of 22\.$/,
    ),
  ).toBeVisible();
  expect(openMeteo.forecasts).toBe(tripRequests + adviceRequests);

  await advice.getByRole("button", { name: "Leave Sat, Dec 19 at 10:00" }).click();
  await expect(page).toHaveURL(/depart=2026-12-19T10%3A00/);
  // Leaving then closes the advice, focus back on its button.
  await expect(advice).toHaveCount(0);
  await expect(advise).toHaveAttribute("aria-expanded", "false");
  await expect(advise).toBeFocused();
  await expect(page.getByLabel(trip.departure, { exact: true })).toHaveValue("2026-12-19T10:00");
  await expect(stops(page).first()).toContainText("10:00");
  const end = stops(page).last();
  await expect(end).toContainText("11:40");
  await expect(end).toContainText("Clear");
  // The advice's forecast holds the trip's new days, so nothing is asked again.
  const leftRequests = openMeteo.forecasts;
  expect(leftRequests).toBe(tripRequests + adviceRequests);

  await advise.click();
  await expect(
    advice.getByText(
      "Your departure, Sat, Dec 19 at 10:00, gives the best weather on the way of the 22 compared.",
    ),
  ).toBeVisible();
  await expect(advice.getByText(trip.adviceYours, { exact: true })).toBeVisible();
  expect(openMeteo.forecasts).toBe(leftRequests);
  // Pressed again, it closes the advice.
  await advise.click();
  await expect(advice).toHaveCount(0);
  await expect(advise).toBeFocused();
});

test("puts focus back on When to leave? when the advice closes under it", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  await expect(stops(page).last()).toContainText("2.4 mm");
  const advice = page.getByRole("region", { name: trip.advice });
  const advise = page.getByRole("button", { name: trip.adviseButton });
  await advise.click();
  const leave = advice.getByRole("button", { name: "Leave Sat, Dec 19 at 10:00" });
  await leave.focus();
  // A new UTC day moves the forecast's days on, a new question: the advice closes.
  await page.clock.setFixedTime(new Date("2026-12-20T00:30:00Z"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(advice).toHaveCount(0);
  await expect(advise).toBeFocused();
});

test("puts focus on the routes when the advice closes with When to leave?", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  await expect(stops(page).last()).toContainText("2.4 mm");
  const advice = page.getByRole("region", { name: trip.advice });
  await page.getByRole("button", { name: trip.adviseButton }).click();
  await advice.getByRole("button", { name: "Leave Sat, Dec 19 at 10:00" }).focus();
  // Another trip's routes, held on their way, take the tools with the old ones.
  await page.route("**/api/routes", () => {});
  await page.evaluate(() =>
    window.history.pushState(
      null,
      "",
      "/?from=Lisbon%2CPortugal%2C38.71667%2C-9.13333&to=Zagreb%2CCroatia%2C45.81444%2C15.97798",
    ),
  );
  await expect(page.getByRole("status").filter({ hasText: trip.findingRoutes })).toBeVisible();
  await expect(advice).toHaveCount(0);
  await expect(page.getByRole("button", { name: trip.adviseButton })).toHaveCount(0);
  await expect(page.getByRole("region", { name: trip.routes })).toBeFocused();
});

test("draws the rain and temperature along the way, with a table, and the weather now without a departure", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  // Leaving Sun 12:00, the stops reached after Mon 01:00 (00:00 UTC) are in the fixture's rain.
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  const graph = page.getByRole("figure").filter({ hasText: trip.graph });
  const wholeRoute = page.getByRole("button", { name: trip.wholeRoute });
  await expect(stops(page).last()).toContainText("2.4 mm");
  // Closed until asked for.
  await expect(graph).toHaveCount(0);
  await expect(wholeRoute).toHaveAttribute("aria-expanded", "false");
  await wholeRoute.click();
  await expect(wholeRoute).toHaveAttribute("aria-expanded", "true");
  await expect(graph).toBeVisible();
  const summary = /^Wettest: 2\.4 mm at .+, Mon \d{2}:\d{2}; 8 to 13 °C$/;
  await expect(graph.getByText(summary)).toBeVisible();
  const drawing = graph.getByRole("img");
  await expect(drawing).toHaveAccessibleName(summary);
  // The temperature line and the rain bars are drawn. Besides bars, the drawing's own rects are
  // only the night bands (left out by their fill) and the snow key, shown only beside a snow bar.
  await expect(drawing.locator(":scope > path")).toHaveAttribute("d", /^M[\d.]+ [\d.]+ L/);
  await expect(drawing.locator(":scope > rect:not(.fill-muted)").first()).toBeVisible();

  const table = graph.getByRole("table");
  await expect(table).toBeHidden();
  await graph.getByText(trip.graphTable, { exact: true }).click();
  await expect(table).toBeVisible();
  // A row for each of the 55 stops, all within the forecast, under the header row.
  await expect(table.getByRole("row")).toHaveCount(56);
  await expect(table.getByRole("row").nth(1)).toContainText("Zagreb");
  await expect(table.getByRole("row").last()).toContainText("2.4 mm");

  // Without a departure: every stop's weather at 09:00 (08:00 UTC, clear), by km from the start.
  await openSettings(page);
  await page.getByRole("checkbox", { name: trip.timed }).uncheck();
  await expect(page).toHaveURL(/depart=none/);
  await expect(stops(page)).toHaveCount(55);
  await expect(wholeRoute).toHaveAttribute("aria-expanded", "true");
  const now = "Weather now, not when you get there: No rain on the way; 13 °C all the way";
  await expect(graph.getByText(now, { exact: true })).toBeVisible();
  await expect(drawing).toHaveAccessibleName(now);
  await expect(drawing.getByText("Now, Sat 09:00", { exact: true })).toBeVisible();
  await graph.getByText(trip.graphTable, { exact: true }).click();
  await expect(table.getByRole("columnheader", { name: trip.graphDistance })).toHaveCount(1);
  await expect(table.getByRole("row")).toHaveCount(56);
  await expect(table.getByRole("row").nth(2)).toContainText("City 4");
  await expect(table.getByRole("row").nth(2)).toContainText("55 km");
  // The stops themselves still list no weather.
  await expect(page.getByRole("list", { name: trip.stops })).not.toContainText(/\d mm/);
});

test("keeps the whole route's chart open as the route and spacing change", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  const graph = page.getByRole("figure").filter({ hasText: trip.graph });
  const wholeRoute = page.getByRole("button", { name: trip.wholeRoute });
  const advise = page.getByRole("button", { name: trip.adviseButton });
  const save = page.getByRole("button", { name: trip.saveList });
  await wholeRoute.click();
  await expect(graph).toBeVisible();

  // The tools stay where they are while the other route's towns load, and work once listed.
  let listTowns = () => {};
  const listed = new Promise<void>((resolve) => {
    listTowns = resolve;
  });
  await page.route("**/api/towns", async (route) => {
    await listed;
    await route.fallback();
  });
  const boxes = async () =>
    Promise.all([advise, save, wholeRoute].map((button) => button.boundingBox()));
  const before = await boxes();
  await routeCards(page).nth(1).click();
  await expect(advise).toHaveAttribute("aria-disabled", "true");
  expect(await boxes()).toEqual(before);
  listTowns();
  await expect(stops(page).last()).toContainText("2,811 km");
  await expect(graph).toBeVisible();
  await save.click();
  await expect(saveDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");

  await openSettings(page);
  await page.getByRole("slider", { name: trip.spacing }).focus();
  await page.keyboard.press("End");
  await expect(page).toHaveURL(/spacing=200/);
  await expect(wholeRoute).toHaveAttribute("aria-expanded", "true");
  await expect(stopsRegion(page).getByText(/, one about every 200 km$/)).toBeVisible();
  await expect(graph).toBeVisible();
});

test("tells the whole route's loading and failure in one live region", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("https://*.open-meteo.com/v1/forecast**", async (route) => {
    await answered;
    await route.fulfill({ status: 500, body: "{}" });
  });
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  await page.getByRole("button", { name: trip.wholeRoute }).click();
  const note = page.locator("#route-graph").getByRole("status");
  await expect(note).toHaveText(trip.loadingForecast);
  // Marked, so a new element taking its place would fail the check below.
  await note.evaluate((element) => element.setAttribute("data-first", ""));
  answer();
  await expect(note).toHaveText(trip.forecastFailed);
  await expect(note).toHaveAttribute("data-first", "");
});

test("says the whole route has no forecast yet for a trip past it", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  // The fixtures' forecast ends with 2026-12-22 (UTC).
  await page.goto(`${sharedTrip}&depart=2026-12-30T10%3A00`);
  await expect(stops(page).last()).toContainText(trip.beyond);
  await page.getByRole("button", { name: trip.wholeRoute }).click();
  await expect(page.getByText(trip.graphNoForecast)).toBeVisible();
});

test("shows the whole route's panel only while there are routes", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  // The panel the Whole route button opens, which has no role of its own.
  const panel = page.locator("#route-graph");
  await page.getByRole("button", { name: trip.wholeRoute }).click();
  await expect(panel.getByRole("figure")).toBeVisible();

  await openSettings(page);
  await page.getByRole("button", { name: trip.newTrip }).click();
  await expect(routeCards(page)).toHaveCount(0);
  await expect(panel).toHaveCount(0);

  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("**/api/routes", async (route) => {
    await answered;
    await route.fulfill({ status: 503, json: { ok: false, error: "notConfigured" } });
  });
  await choose(page, trip.startSearch, "Lisbon", "Choose Lisbon, Portugal");
  await choose(page, trip.endSearch, "Zagreb", "Choose Zagreb, Croatia");
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page.getByRole("status").filter({ hasText: trip.findingRoutes })).toBeVisible();
  await expect(panel).toHaveCount(0);
  answer();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(trip.notConfigured);
  await expect(panel).toHaveCount(0);
});

test("puts the routes and their tools in one row, the days in the first screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const routes = await page.getByRole("list", { name: trip.routes, exact: true }).boundingBox();
  for (const name of [trip.adviseButton, trip.saveList, trip.wholeRoute, trip.mapButton]) {
    const button = await page.getByRole("button", { name }).boundingBox();
    expect(
      routes &&
        button &&
        button.y < routes.y + routes.height &&
        button.y + button.height > routes.y,
    ).toBe(true);
  }
  // The first day's heading and its first stop show without scrolling.
  const firstDay = daySections(page).first();
  const [heading, firstRow] = await Promise.all(
    [firstDay.getByRole("heading").first(), firstDay.getByRole("listitem").first()].map((each) =>
      each.boundingBox(),
    ),
  );
  expect(heading && heading.y + heading.height).toBeLessThanOrEqual(900);
  expect(firstRow && firstRow.y + firstRow.height).toBeLessThanOrEqual(900);
});

test("draws each day's rain and temperature on one scale", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  // Leaving Sun 12:00, the stops reached after Mon 01:00 (00:00 UTC) are in the fixture's rain.
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const caption = /^-?\d+( to -?\d+)? °C, /;
  for (const index of [0, 1, 2]) {
    const day = daySections(page).nth(index);
    await expect(day.getByText(caption)).toBeVisible();
    await expect(day.locator('svg[preserveAspectRatio="none"] path')).toHaveAttribute(
      "d",
      /^M[\d.]+ [\d.]+ L/,
    );
  }
  await expect(
    stopsRegion(page)
      .getByText(/, 2\.4 mm at .+$/)
      .first(),
  ).toBeVisible();

  // Without a departure the rows show no weather, and the days no strip.
  await openSettings(page);
  await page.getByRole("checkbox", { name: trip.timed }).uncheck();
  await expect(page).toHaveURL(/depart=none/);
  await expect(stopsRegion(page).getByText(caption)).toHaveCount(0);
});

test.describe("highlights", () => {
  // Leaving Sun 12:00 at 8 h a day: Sunday is dry; Monday's and Tuesday's stops, each opening
  // with the night's stop left that morning, are in the fixture's rain, which covers Tuesday's
  // whole day; Wednesday is past it.
  const highlighted = `${sharedTrip}&depart=2026-12-20T12%3A00&drive=8`;
  const highlightGroup = (page: Page) =>
    page.getByRole("group", { name: trip.highlightLegend, exact: true });
  const dayOn = (page: Page, date: string) =>
    daySections(page).filter({ has: page.getByRole("heading", { name: new RegExp(date) }) });
  const dayRows = (day: Locator) =>
    day.getByRole("list", { name: /^Day \d+ stops$/ }).getByRole("listitem");

  /** Sunday has no highlighted row and no count; every row of Monday and Tuesday is, its
   * opening one too, each day counting them. */
  async function expectRainHighlighted(page: Page) {
    const sunday = dayOn(page, "Sun, Dec 20");
    await expect(sunday.locator("[data-highlighted]")).toHaveCount(0);
    await expect(sunday.getByText(/ with rain$/)).toHaveCount(0);
    for (const date of ["Mon, Dec 21", "Tue, Dec 22"]) {
      const day = dayOn(page, date);
      const count = await dayRows(day).count();
      expect(count).toBeGreaterThan(1);
      await expect(day.locator("[data-highlighted]")).toHaveCount(count);
      await expect(day.getByText(`${count} stops with rain`, { exact: true })).toBeVisible();
      await expect(dayRows(day).first().locator("[data-highlight]")).toHaveText(
        `${trip.highlightLead}${trip.highlightLeaving.replace("{highlight}", trip.highlight.rain)}`,
      );
    }
  }

  test("highlights the stops in the weather ticked, and remembers the ticks", async ({
    page,
    context,
  }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(highlighted);
    await expect(daySections(page)).toHaveCount(4);
    const boxes = highlightGroup(page).getByRole("checkbox");
    await expect(boxes).toHaveCount(6);
    for (const box of await boxes.all()) await expect(box).not.toBeChecked();
    await expect(stopsRegion(page).locator("[data-highlighted]")).toHaveCount(0);

    const rain = highlightGroup(page).getByRole("checkbox", {
      name: trip.highlight.rain,
      exact: true,
    });
    await rain.focus();
    await page.keyboard.press("Space");
    await expect(rain).toBeChecked();
    await expectRainHighlighted(page);

    await page.reload();
    await expect(rain).toBeChecked();
    await expectRainHighlighted(page);

    // Another tab of this browser keeps them too.
    const other = await context.newPage();
    await fakeOpenMeteo(other);
    await fakeRouteApi(other);
    await other.goto(highlighted);
    await expect(
      highlightGroup(other).getByRole("checkbox", { name: trip.highlight.rain, exact: true }),
    ).toBeChecked();
    await expectRainHighlighted(other);
    await flushAndClose(other);

    await rain.uncheck();
    await expect(stopsRegion(page).locator("[data-highlighted]")).toHaveCount(0);

    // Without a departure the rows show no weather to highlight.
    await openSettings(page);
    await page.getByRole("checkbox", { name: trip.timed }).uncheck();
    await expect(page).toHaveURL(/depart=none/);
    await expect(highlightGroup(page)).toHaveCount(0);
  });

  test("offers no highlight for a trip past the forecast, or when it fails", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    // The fixtures' forecast ends with 2026-12-22 (UTC).
    await page.goto(`${sharedTrip}&depart=2026-12-30T10%3A00&drive=8`);
    await expect(stops(page).last()).toContainText(trip.beyond);
    await expect(highlightGroup(page)).toHaveCount(0);

    await page.route("https://*.open-meteo.com/v1/forecast**", (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    await page.goto(highlighted);
    await expect(stopsRegion(page).getByText(trip.forecastFailed)).toBeVisible();
    await expect(highlightGroup(page)).toHaveCount(0);
  });

  test("marks the highlighted stops on each day's strip", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(highlighted);
    await expect(daySections(page)).toHaveCount(4);
    const stripMarks = stopsRegion(page).locator("[data-mark], [data-highlighted-bar]");
    await expect(stripMarks).toHaveCount(0);

    await highlightGroup(page)
      .getByRole("checkbox", { name: trip.highlight.rain, exact: true })
      .check();
    // A mark for each highlighted row, the opening one's (left that morning) included.
    for (const date of ["Mon, Dec 21", "Tue, Dec 22"]) {
      const day = dayOn(page, date);
      const rows = await dayRows(day).count();
      await expect(day.locator("[data-highlighted]")).toHaveCount(rows);
      await expect(day.locator("[data-mark]")).toHaveCount(rows);
      await expect(day.locator("[data-highlighted-bar]")).not.toHaveCount(0);
    }
    await expect(dayOn(page, "Sun, Dec 20").locator("[data-mark]")).toHaveCount(0);
  });

  test("marks a stop on the strip though it has no rain to draw", async ({ page }) => {
    // Fog through Sunday (UTC), the usual rain after.
    await fakeOpenMeteo(page, {
      routeWeather: (hour) =>
        hour < 48 ? { temperature: 6, code: 45, precipitation: 0, chance: 5 } : clearThenRain(hour),
    });
    await fakeRouteApi(page);
    await page.goto(highlighted);
    await expect(daySections(page)).toHaveCount(4);
    await highlightGroup(page)
      .getByRole("checkbox", { name: trip.highlight.fog, exact: true })
      .check();
    const sunday = dayOn(page, "Sun, Dec 20");
    const rows = await dayRows(sunday).count();
    await expect(sunday.locator("[data-highlighted]")).toHaveCount(rows);
    await expect(dayRows(sunday).first().locator("[data-highlight]")).toHaveText(
      `${trip.highlightLead}${trip.highlight.fog}`,
    );
    await expect(sunday.locator("[data-mark]")).toHaveCount(rows);
    await expect(sunday.getByText(/, dry$/)).toBeVisible();
  });

  test("highlights only the stops reached in the rain, and counts them", async ({ page }) => {
    // Rain only at 13:00 and 14:00 UTC on Sunday: arrivals from 13:30 to 15:29 in Zagreb.
    await fakeOpenMeteo(page, {
      routeWeather: (hour) =>
        hour === 37 || hour === 38
          ? { temperature: 9, code: 61, precipitation: 1.2, chance: 80 }
          : { temperature: 9, code: 3, precipitation: 0, chance: 10 },
    });
    await fakeRouteApi(page);
    await page.goto(highlighted);
    await expect(daySections(page)).toHaveCount(4);
    await highlightGroup(page)
      .getByRole("checkbox", { name: trip.highlight.rain, exact: true })
      .check();
    const sunday = dayOn(page, "Sun, Dec 20");
    const rows = await dayRows(sunday).all();
    const expected: boolean[] = [];
    for (const row of rows) {
      const [, hours = "0", minutes = "0"] =
        ((await row.textContent()) ?? "").match(/(\d\d):(\d\d)/) ?? [];
      const minute = Number(hours) * 60 + Number(minutes);
      expected.push(minute >= 13 * 60 + 30 && minute < 15 * 60 + 30);
    }
    const wet = expected.filter(Boolean).length;
    expect(wet).toBeGreaterThan(0);
    expect(wet).toBeLessThan(rows.length);
    for (const [index, row] of rows.entries()) {
      if (expected[index]) await expect(row).toHaveAttribute("data-highlighted");
      else await expect(row).not.toHaveAttribute("data-highlighted");
    }
    await expect(sunday.locator("[data-highlighted]")).toHaveCount(wet);
    const count = wet === 1 ? "1 stop with rain" : `${wet} stops with rain`;
    await expect(sunday.getByText(count, { exact: true })).toBeVisible();
    await expect(stopsRegion(page).locator("[data-highlighted]")).toHaveCount(wet);
  });

  test("names strong gusts on the stops they reach", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.searchParams.get("timeformat") === "unixtime") {
        asked.push(url.searchParams.get("hourly") ?? "");
      }
    });
    await fakeOpenMeteo(page, {
      routeWeather: (hour) => ({ ...clearThenRain(hour), gusts: 70 }),
    });
    await fakeRouteApi(page);
    await page.goto(highlighted);
    await expect(daySections(page)).toHaveCount(4);
    await highlightGroup(page)
      .getByRole("checkbox", { name: trip.highlight.wind, exact: true })
      .check();
    const sunday = dayOn(page, "Sun, Dec 20");
    await expect(dayRows(sunday).first().locator("[data-highlight]")).toHaveText(
      `${trip.highlightLead}Strong wind (gusts 70 km/h)`,
    );
    expect(asked.every((hourly) => hourly.split(",").includes("wind_gusts_10m"))).toBe(true);
    expect(asked.length).toBeGreaterThan(0);
  });
});

test("keeps a strip's place on a day the forecast doesn't reach", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  // The fixtures' forecast ends with 2026-12-22 (UTC): day 1 is in it, the others aren't.
  await page.goto(`${sharedTrip}&depart=2026-12-22T12%3A00&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const [first, second] = [daySections(page).nth(0), daySections(page).nth(1)];
  await expect(first.getByText(/^-?\d+( to -?\d+)? °C, /)).toBeVisible();
  // Besides its rows' notes, the day says it once more in its strip's place.
  const beyond = (within: typeof first) => within.getByText(trip.beyond, { exact: true });
  await expect(beyond(second).first()).toBeVisible();
  expect((await beyond(second).count()) - (await beyond(second.getByRole("list")).count())).toBe(1);
  // Its rows start level with the day's beside it, its one-line note held two lines high as a
  // caption is.
  const [firstRow, secondRow] = await Promise.all(
    [first, second].map((day) => day.getByRole("listitem").first().boundingBox()),
  );
  expect(secondRow?.y).toBeCloseTo(firstRow?.y ?? 0, 0);
});

test("fits each day's strip in its card on a phone, its caption whole in two lines", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00&drive=8`);
  const day = daySections(page).first();
  const strip = day.locator('svg[preserveAspectRatio="none"]');
  const caption = day.getByText(/^-?\d+( to -?\d+)? °C, /);
  await expect(caption).toBeVisible();
  const [card, drawing, line] = await Promise.all(
    [day, strip, caption].map((each) => each.boundingBox()),
  );
  expect(
    card && drawing && drawing.x >= card.x && drawing.x + drawing.width <= card.x + card.width,
  ).toBe(true);
  // Two lines high whatever its length, so every strip is as high.
  expect(line?.height).toBeCloseTo(32, 0);
  // A longer one, as a day with snow at a second stop and a forecast ending partway gets, wraps
  // whole onto its second line, leaving the rows where they were.
  const firstRow = day.getByRole("listitem").first();
  const rowBefore = await firstRow.boundingBox();
  await caption.evaluate((each) => {
    each.textContent = "8 to 13 °C, 2.4 mm at City 148, snow at City 76; forecast until City 200";
  });
  const lines = await caption.evaluate((each) => {
    const range = document.createRange();
    range.selectNodeContents(each);
    return { count: range.getClientRects().length, cut: each.scrollHeight > each.clientHeight };
  });
  expect(lines).toEqual({ count: 2, cut: false });
  expect((await firstRow.boundingBox())?.y).toBe(rowBefore?.y);
});

test("keeps the rain bars on the line's scale at a larger root font size", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00&drive=8`);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "20px";
  });
  const drawings = stopsRegion(page).locator('div:has(> svg[preserveAspectRatio="none"])');
  await expect(drawings.locator("> div").first()).toBeVisible();
  // Every bar stands on the drawing's foot, the line's box growing with the font.
  const feet = await drawings.evaluateAll((all) =>
    all.flatMap((drawing) => {
      const box = drawing.getBoundingClientRect();
      return [...drawing.querySelectorAll(":scope > div")].map((bar) => ({
        foot: bar.getBoundingClientRect().bottom - box.bottom,
        height: box.height,
      }));
    }),
  );
  expect(feet.length).toBeGreaterThan(0);
  for (const { foot, height } of feet) {
    expect(foot).toBeCloseTo(0, 0);
    expect(height).toBe(50);
  }
});

test("holds the strip's place while the forecast loads", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("https://*.open-meteo.com/v1/forecast**", async (route) => {
    await answered;
    await route.fallback();
  });
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00&drive=8`);
  const day = daySections(page).first();
  const firstRow = day.getByRole("listitem").first();
  await expect(firstRow).toBeVisible();
  // Measured from the day's top, as the note that the forecast is loading goes from above it.
  const rowOffset = async () => {
    const [section, row] = await Promise.all([day.boundingBox(), firstRow.boundingBox()]);
    return section && row ? row.y - section.y : null;
  };
  const before = await rowOffset();
  answer();
  await expect(day.getByText(/^-?\d+( to -?\d+)? °C, /)).toBeVisible();
  expect(await rowOffset()).toBe(before);
});

test("moves every arrival when another departure is typed", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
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

/** Whether the field's calendar is open, read once the last click's handling has run and long
 * enough after it that the next click is not taken as one to shut it. */
const calendarShown = (field: Locator) =>
  field.evaluate(
    (input, wait) =>
      new Promise<boolean>((answer) =>
        setTimeout(() => requestAnimationFrame(() => answer(input.matches(":open"))), wait),
      ),
    SHUT_GRACE_MS,
  );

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

test.describe("typing a departure into the field's parts", () => {
  // Parts are reached by their place: the year is third and the hour fourth whether the browser
  // puts the month or the day first. Their order follows the machine's region, which neither the
  // page's locale nor Chromium's --lang changes on macOS; a region writing the year first
  // (Japanese, Swedish, Hungarian) would type these into the wrong parts.

  test("writes no year on the way to the one typed", async ({ page }) => {
    const writes = await recordWrites(page);
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    await field.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    // Slower than an address commits, or a superseded write would never reach the history.
    await field.pressSequentially("2026", { delay: 400 });
    await expect(page).toHaveURL(/depart=2026-12-20T12%3A00(&|$)/);
    const { addresses, kept } = await writes();
    expect(addresses.filter((address) => address.includes("depart=0"))).toEqual([]);
    expect(kept.filter((query) => query.includes("depart=0"))).toEqual([]);
  });

  test("takes no year the forecast doesn't cover, and says why", async ({ page }) => {
    const writes = await recordWrites(page);
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    await field.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await field.pressSequentially("1999", { delay: 400 });
    // Nothing is said while typing, as the year passes through others on the way.
    await expect(outsideHint(page)).toHaveCount(0);
    // Tab would only move to the next part.
    await field.blur();
    await expect(outsideHint(page)).toBeVisible();
    await expect(field).toHaveValue("2026-12-20T12:00");
    await expect(page).toHaveURL(/depart=2026-12-20T12%3A00(&|$)/);
    const { addresses, kept } = await writes();
    expect(addresses.filter((address) => address.includes("depart=1999"))).toEqual([]);
    expect(kept.filter((query) => query.includes("depart=1999"))).toEqual([]);
  });

  test("puts the time back when left with a part cleared, says why, and clears that on the next one", async ({
    page,
  }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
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
  });

  test("refuses a day past the forecast, offering only the days it covers", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    // The forecast's hours, 00:00 UTC on the pinned clock's day to 23:00 UTC on its sixteenth,
    // as Zagreb reads them.
    await expect(field).toHaveAttribute("min", "2026-12-19T01:00");
    await expect(field).toHaveAttribute("max", "2027-01-04T00:00");
    await field.fill("2027-02-01T10:00");
    await field.blur();
    await expect(outsideHint(page)).toBeVisible();
    await expect(field).toHaveValue("2026-12-20T12:00");
    await expect(page).toHaveURL(/depart=2026-12-20T12%3A00(&|$)/);

    // Said once: folding the settings and opening them again drops it.
    const edit = page.getByRole("button", { name: trip.editTrip });
    await edit.click();
    await expect(field).toBeHidden();
    await edit.click();
    await expect(field).toHaveValue("2026-12-20T12:00");
    await expect(outsideHint(page)).toHaveCount(0);
  });

  test("opens the calendar on a click anywhere in the field, not on keyboard focus", async ({
    page,
  }) => {
    const pickersAsked = await stubPicker(page);
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    await hourUpByKeyboard(page, field);
    await expect(page).toHaveURL(/depart=2026-12-20T13%3A00(&|$)/);
    expect(await pickersAsked()).toBe(0);

    // The middle of the field, away from the calendar icon at its end.
    await field.click();
    await expect.poll(pickersAsked).toBe(1);
  });

  test("shuts the open calendar on another click in the field", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    await field.click();
    expect(await calendarShown(field)).toBe(true);
    await field.click();
    expect(await calendarShown(field)).toBe(false);
    await field.click();
    expect(await calendarShown(field)).toBe(true);
  });

  test("shuts a calendar opened from the keyboard on a click in the field", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
    const field = (await openSettings(page)).getByLabel(trip.departure, { exact: true });
    await field.focus();
    // Space, as Chromium leaves Alt+Down unanswered on this page under test.
    await page.keyboard.press("Space");
    expect(await calendarShown(field)).toBe(true);
    await field.click();
    expect(await calendarShown(field)).toBe(false);
  });

  for (const support of ["refuses", "missing"] satisfies PickerSupport[]) {
    test(`keeps the field working when the browser ${support === "refuses" ? "refuses" : "lacks"} the calendar`, async ({
      page,
    }) => {
      const errors: Error[] = [];
      page.on("pageerror", (error) => errors.push(error));
      await stubPicker(page, support);
      await fakeOpenMeteo(page);
      await fakeRouteApi(page);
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
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page).first()).toContainText(/\d mm/);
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
  await expect(list).not.toContainText(/\d mm/);
  await expect(stops(page).last()).toContainText("Lisbon");
  await expect(page.getByText(trip.nonStop)).toHaveCount(0);
  await expect(page.getByText(/^Times in /)).toHaveCount(0);

  // Finding another destination keeps the trip without a departure.
  await page.getByRole("button", { name: "Clear Lisbon" }).click();
  await choose(page, trip.endSearch, "Oslo", "Choose Oslo, Norway");
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(/to=Oslo.*depart=none/);
  await expect(stops(page).last()).toContainText("Oslo");
  await expect(list).not.toContainText(/\d mm/);

  // Other places found, the form folds again.
  await openSettings(page);
  await timed.check();
  await expect(page).not.toHaveURL(/depart=/);
  await expect(page.getByLabel(trip.departure, { exact: true })).toHaveValue("2026-12-19T10:00");
  await expect(stops(page).first()).toContainText("10:00");
  await expect(stops(page).first()).toContainText(/\d mm/);
});

test("explains when route planning isn't set up", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page, { routesError: "notConfigured" });
  await page.goto(sharedTrip);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(trip.notConfigured);
  await expect(page.getByRole("button", { name: trip.retry })).toHaveCount(0);
  await expect(routeCards(page)).toHaveCount(0);
});

test("lists places by km when towns can't be looked up, and retries", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page, { failTownsOnce: true });
  await page.goto(sharedTrip);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(trip.townsFailed);
  await expect(stops(page)).toHaveCount(55);
  await expect(stops(page).nth(1)).toContainText("Km 50");
  await expect(stops(page).nth(1)).toContainText("Clear");
  // The km marks' forecast loads, so the whole route is drawn, not said to lie past the forecast.
  await page.getByRole("button", { name: trip.wholeRoute }).click();
  await expect(page.locator("#route-graph").getByRole("figure")).toBeVisible();
  await expect(page.getByText(trip.graphNoForecast)).toHaveCount(0);
  await page.getByRole("button", { name: trip.retry }).click();
  await expect(stops(page).nth(1)).toContainText("City 4");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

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

async function saveRoute(page: Page) {
  await page.getByRole("button", { name: trip.saveList }).click();
  await expect(saveDialog(page).getByLabel(messages.savedLists.name)).toHaveValue(
    "Zagreb → Lisbon",
  );
  // Accounts are off in e2e, so the list is kept in this browser.
  await expect(saveDialog(page).getByText(messages.savedLists.keptInBrowser)).toBeVisible();
  await saveDialog(page).getByRole("button", { name: messages.savedLists.save }).click();
  await expect(saveDialog(page).getByText("Saved Zagreb → Lisbon")).toBeVisible();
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

test("spreads the drive over days, with a night on the way at the end of each", async ({
  page,
}) => {
  // The towns along the fake route have no fixture of their own.
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  // Leaving Sat 10:00, 4 h then 8 h a day: three days drive at most 22 of the 25.7 h.
  await page.goto(`${sharedTrip}&drive=4%2C8`);
  // Each night's stop also opens the next day.
  await expect(stops(page)).toHaveCount(58);
  await expect(page.getByText("Drives 4 h, 8 h a day, each day leaving at 10:00.")).toBeVisible();
  await expect(page.getByText(trip.nonStop)).toHaveCount(0);
  await expect(daySections(page)).toHaveCount(4);
  const dates = ["Sat, Dec 19", "Sun, Dec 20", "Mon, Dec 21", "Tue, Dec 22"];
  for (const [index, date] of dates.entries()) {
    await expect(daySections(page).nth(index)).toHaveAccessibleName(`Day ${index + 1} · ${date}`);
  }
  for (const [index, leaves] of ["Sun 10:00", "Mon 10:00", "Tue 10:00"].entries()) {
    const day = daySections(page).nth(index);
    await expect(day.getByText(/^Night in .+ · leaves /)).toHaveText(
      new RegExp(`^Night in .+ · leaves ${leaves}$`),
    );
    await expect(day.getByText(/^Arrives \d\d:\d\d$/)).toBeVisible();
    await expect(day.getByLabel(`Day ${index + 1} leaves at`)).toHaveValue("10:00");
    // The next day starts where this one ended, leaving in the morning.
    const line = (await day.getByText(/^Night in /).textContent()) ?? "";
    const night = line.replace(/^Night in (.+) · leaves .*$/, "$1");
    const opening = daySections(page)
      .nth(index + 1)
      .getByRole("listitem")
      .first();
    await expect(opening).toContainText(night);
    await expect(opening).toContainText("10:00");
  }
  // Lisbon is reached on the fourth day, which ends there.
  await expect(stops(page).filter({ hasText: "Wed, Dec 23" })).toHaveCount(0);
  await expect(
    daySections(page)
      .last()
      .getByText(/^Night in /),
  ).toHaveCount(0);
  await expect(stops(page).last()).toContainText("Lisbon");
  const settings = await openSettings(page);
  await expect(settings.getByRole("textbox", { name: "Hours driven on day 1" })).toHaveValue("4");
  await expect(settings.getByText("then 8 h a day, 2 more days")).toBeVisible();

  await saveRoute(page);
  await saveDialog(page).getByRole("button", { name: trip.openInCompare }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-19$/);
  const lisbonRow = page.getByRole("main").getByRole("listitem").filter({ hasText: "Lisbon" });
  await expect(lisbonRow.getByRole("heading", { name: /Day 4 · Tue, Dec 22/ })).toBeVisible();
});

test("ends each day near its driving hours", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  const [first, second] = [daySections(page).first(), daySections(page).nth(1)];
  await expect(first.getByLabel("Day 1 leaves at")).toHaveValue("10:00");
  const times = (await first.getByText(/^Arrives \d\d:\d\d$/).textContent()) ?? "";
  const [hours = 0, minutes = 0] = times.slice(-5).split(":").map(Number);
  // 8 h from 10:00, within half an hour either way.
  expect(hours * 60 + minutes).toBeGreaterThanOrEqual(17 * 60 + 30);
  expect(hours * 60 + minutes).toBeLessThanOrEqual(18 * 60 + 30);
  await expect(second.getByLabel("Day 2 leaves at")).toHaveValue("10:00");
  await expect(second.getByText(/^Arrives /)).toBeVisible();
});

test("ends an 11 h day near 11 h, the stops before it evenly spread", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=11&spacing=150`);
  const first = daySections(page).first();
  const times = (await first.getByText(/^Arrives \d\d:\d\d$/).textContent()) ?? "";
  const minutesOf = (time: string) => {
    const [hours = 0, minutes = 0] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  // 11 h from 10:00, within half an hour either way.
  expect(Math.abs(minutesOf(times.slice(-5)) - 21 * 60)).toBeLessThanOrEqual(30);
  const rows = await first.getByRole("list", { name: "Day 1 stops" }).getByRole("listitem").all();
  const arrivals = await Promise.all(
    rows.map(async (row) =>
      minutesOf(((await row.textContent()) ?? "").match(/\d\d:\d\d/)?.[0] ?? ""),
    ),
  );
  const gaps = arrivals.slice(1).map((arrival, index) => arrival - (arrivals[index] ?? 0));
  expect(gaps.length).toBeGreaterThanOrEqual(3);
  // Even by km, so roughly even in time on the fixture's steady roads.
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  for (const gap of gaps) expect(Math.abs(gap - mean)).toBeLessThanOrEqual(mean * 0.35);
});

test("shows each stop's height and each day's highest point", async ({ page }) => {
  const calls = await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  // Zagreb, at the road's start, 250 m up.
  await expect(stops(page).first()).toContainText("0 km250 m alt.");
  await expect(stops(page).first().getByText("Road altitude 250 m")).toBeAttached();
  await expect(
    daySections(page)
      .first()
      .getByText(/^Highest point about 1,370 m at km 390$/),
  ).toBeVisible();
  await expect(stopsRegion(page).getByText(trip.loadingHeights)).toHaveCount(0);
  // The route's 91 points fit one request, asked once whatever the hours.
  expect(calls.elevations).toBe(1);
  await daySections(page)
    .first()
    .getByRole("textbox", { name: "Hours driven on day 1, in its section" })
    .fill("6");
  await expect(page).toHaveURL(/drive=6%2C8(&|$)/);
  await expect(
    daySections(page)
      .first()
      .getByText(/^Highest point /),
  ).toBeVisible();
  expect(calls.elevations).toBe(1);
});

test("gives a place to pass its road height too", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(
    `${sharedTrip}&depart=2026-12-20T10%3A00&drive=8&via=Oslo%2CNorway%2C59.91273%2C10.74609`,
  );
  await expect(stops(page).filter({ hasText: "Oslo" }).first()).toContainText(/\d m alt\./);
});

test("says when the road's heights can't be loaded, and tries again", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  let failing = true;
  await page.route("https://api.open-meteo.com/v1/elevation?*", (route) =>
    failing ? route.fulfill({ status: 500, body: "{}" }) : route.fallback(),
  );
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  const failed = stopsRegion(page).getByText(trip.heightsFailed);
  await expect(failed).toBeVisible();
  // The stops are still listed, without heights.
  await expect(stops(page).first()).toBeVisible();
  await expect(stopsRegion(page).getByText(/ m alt\.$/)).toHaveCount(0);
  await expect(stopsRegion(page).getByText(/^Highest point /)).toHaveCount(0);
  failing = false;
  await failed.locator("..").getByRole("button", { name: trip.retry }).click();
  await expect(failed).toHaveCount(0);
  await expect(
    daySections(page)
      .first()
      .getByText(/^Highest point about 1,370 m at km 390$/),
  ).toBeVisible();
});

test("links each night to places to stay there, in a new tab", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  const links = daySections(page)
    .first()
    .getByRole("list", { name: /^Places to stay in / });
  await expect(links.getByRole("link")).toHaveText(["Booking.com", "Google Maps", "Airbnb"]);
  await expect(daySections(page).first().getByText("Stay:", { exact: true })).toBeVisible();
  for (const link of await links.getByRole("link").all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  // In on the 20th, leaving at 10:00 on the 21st. Never followed: tests reach no real site.
  await expect(links.getByRole("link", { name: /^Booking\.com: / })).toHaveAttribute(
    "href",
    /checkin=2026-12-20&checkout=2026-12-21/,
  );
  await expect(
    daySections(page)
      .last()
      .getByRole("list", { name: /^Places to stay/ }),
  ).toHaveCount(0);
});

test("sets when each day leaves", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  const dayTwo = page.getByLabel("Day 2 leaves at");
  await dayTwo.fill("07:00");
  await expect(page).toHaveURL(/leave=07%3A00/);
  await expect(nightLine(page, 0)).toHaveText(/ · leaves Mon 07:00$/);
  await expect(daySections(page).nth(1).getByRole("listitem").first()).toContainText("07:00");
  await expect(page.getByLabel("Day 3 leaves at")).toHaveValue("10:00");
  await expect(nightLine(page, 1)).toHaveText(/ · leaves Tue 10:00$/);
  await expect(
    page.getByText("Drives 8 h a day, leaving at 10:00 unless a day says otherwise."),
  ).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Day 2 leaves at")).toHaveValue("07:00");
  await expect(nightLine(page, 0)).toHaveText(/ · leaves Mon 07:00$/);

  // The advice still runs with the days' own times.
  await page.getByRole("button", { name: trip.adviseButton }).click();
  const advice = page.getByRole("region", { name: trip.advice });
  await expect(advice.getByRole("button", { name: /^Leave / }).first()).toBeVisible();

  await page.getByLabel("Day 1 leaves at").fill("09:00");
  await expect(page).toHaveURL(/depart=2026-12-20T09%3A00/);
  await page.getByLabel("Day 2 leaves at").fill("");
  await page.getByLabel("Day 2 leaves at").blur();
  await expect(page).not.toHaveURL(/leave=/);
  await expect(page.getByLabel("Day 2 leaves at")).toHaveValue("09:00");
});

test("puts a day 1 leaving time outside the forecast back, saying why", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-19T10%3A00&drive=8`);
  const dayOne = page.getByLabel("Day 1 leaves at");
  // Before the forecast's first hour on its first day.
  await dayOne.fill("00:00");
  await dayOne.blur();
  await expect(
    page.getByRole("status").filter({ hasText: /^That time is outside the forecast/ }),
  ).toBeVisible();
  await expect(dayOne).toHaveAccessibleDescription(/^That time is outside the forecast/);
  // The time shown is the one kept, so the input isn't marked invalid.
  await expect(dayOne).not.toHaveAttribute("aria-invalid");
  await expect(dayOne).toHaveValue("10:00");
  await expect(page).toHaveURL(/depart=2026-12-19T10%3A00/);
});

test("leaves a later day at its own time from the address", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8&leave=07%3A00`);
  await expect(nightLine(page, 0)).toHaveText(/ · leaves Mon 07:00$/);
  await expect(nightLine(page, 1)).toHaveText(/ · leaves Tue 10:00$/);
  await expect(
    page.getByText("Drives 8 h a day, leaving at 10:00 unless a day says otherwise."),
  ).toBeVisible();
});

test("stacks the days one above the other on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const first = await daySections(page).first().boundingBox();
  const second = await daySections(page).nth(1).boundingBox();
  expect(first && second && second.y >= first.y + first.height).toBe(true);
  expect(first?.x).toBe(second?.x);
});

test("writes the hours driven each day to the address, and drives without stops again", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  const settings = await openSettings(page);
  await settings.getByRole("button", { name: trip.addDriveDay }).click();
  await expect(page).toHaveURL(/drive=8(&|$)/);
  await expect(daySections(page)).toHaveCount(4);
  await expect(stopsRegion(page).getByText(/^Night in .+ · leaves Sun 10:00$/)).toHaveCount(1);
  await settings.getByRole("button", { name: trip.addDriveDay }).click();
  const day2 = settings.getByRole("textbox", { name: "Hours driven on day 2" });
  // Typing writes after a pause, without leaving the input.
  await day2.fill("10.5");
  await expect(page).toHaveURL(/drive=8%2C10.5(&|$)/);
  await expect(day2).toBeFocused();
  // A value that isn't a day's driving isn't written, and says why.
  await day2.fill("20");
  await day2.blur();
  await expect(day2).toHaveAttribute("aria-invalid", "true");
  await expect(day2).toHaveAccessibleDescription("Enter 0.5 to 16 hours, in half hours.");
  await expect(page).toHaveURL(/drive=8%2C10.5(&|$)/);
  // A day left blank is dropped.
  await day2.fill("");
  await day2.blur();
  await expect(page).toHaveURL(/drive=8(&|$)/);
  await expect(day2).toHaveCount(0);

  await settings.getByRole("button", { name: trip.driveNonStop }).click();
  await expect(page).not.toHaveURL(/drive=/);
  await expect(daySections(page)).toHaveCount(0);
  await expect(page.getByText(trip.nonStop)).toBeVisible();
});

const DAY_MS = 24 * 60 * 60 * 1000;

/** Each place and UTC day the route forecast requests asked, as "latitude,longitude@date". */
function placeDays(urls: URL[]): Set<string> {
  const asked = new Set<string>();
  for (const url of urls) {
    const longitudes = (url.searchParams.get("longitude") ?? "").split(",");
    const start = Date.parse(url.searchParams.get("start_date") ?? "");
    const end = Date.parse(url.searchParams.get("end_date") ?? "");
    const dates = Array.from({ length: (end - start) / DAY_MS + 1 }, (_, day) =>
      new Date(start + day * DAY_MS).toISOString().slice(0, 10),
    );
    (url.searchParams.get("latitude") ?? "").split(",").forEach((latitude, index) => {
      for (const date of dates) asked.add(`${latitude},${longitudes[index]}@${date}`);
    });
  }
  return asked;
}

test("asks nothing again for hours per day seen before, nor the advice for the trip's days", async ({
  page,
}) => {
  const openMeteo = await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  const loading = stopsRegion(page).getByText(trip.loadingForecast);
  await expect(stops(page).first()).toContainText("Clear");
  const settings = await openSettings(page);
  const day1 = settings.getByRole("textbox", { name: "Hours driven on day 1" });
  const held = placeDays(openMeteo.routeForecasts);
  const heldRequests = openMeteo.routeForecasts.length;
  await day1.fill("9");
  await expect(page).toHaveURL(/drive=9(&|$)/);
  await expect(loading).toHaveCount(0);
  // The stops the two days' plans share are not asked again.
  const askedAgain = [...placeDays(openMeteo.routeForecasts.slice(heldRequests))];
  expect(askedAgain.length).toBeGreaterThan(0);
  expect(askedAgain.filter((placeDay) => held.has(placeDay))).toEqual([]);
  const asked = openMeteo.forecasts;
  await day1.fill("8");
  await expect(page).toHaveURL(/drive=8(&|$)/);
  await expect(loading).toHaveCount(0);
  await expect(stops(page).first()).toContainText("Clear");
  expect(openMeteo.forecasts).toBe(asked);

  const dateOf = (url: URL, param: string) => Date.parse(url.searchParams.get(param) ?? "");
  const tripEnd = Math.max(...openMeteo.routeForecasts.map((url) => dateOf(url, "end_date")));
  const tripRequests = openMeteo.routeForecasts.length;
  await page.getByRole("button", { name: trip.adviseButton }).click();
  await expect(
    page.getByRole("region", { name: trip.advice }).getByText(/gives the best weather/),
  ).toBeVisible();
  const advice = openMeteo.routeForecasts.slice(tripRequests);
  expect(advice.length).toBeGreaterThan(0);
  for (const url of advice) {
    expect(dateOf(url, "start_date")).toBeGreaterThan(tripEnd);
  }
});

test("moves the nights as hours are typed, without leaving the field or searching again", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  const calls = await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  const days = daySections(page);
  await expect(days).toHaveCount(4);
  const settings = await openSettings(page);
  const day1 = settings.getByRole("textbox", { name: "Hours driven on day 1" });
  await day1.fill("4");
  await expect(page).toHaveURL(/drive=4(&|$)/);
  await expect.poll(() => days.count()).toBeGreaterThan(3);
  await expect(day1).toBeFocused();
  expect(calls.routes).toBe(1);

  // Typing on while the first write arrives keeps what is typed.
  await day1.fill("1");
  await expect(page).toHaveURL(/drive=1(&|$)/);
  await day1.press("End");
  await day1.press("0");
  await expect(page).toHaveURL(/drive=10(&|$)/);
  await expect(day1).toHaveValue("10");
});

test("shows the days side by side on a wide screen, each setting its own hours", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  const calls = await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  const days = daySections(page);
  await expect(days).toHaveCount(4);
  const first = await days.first().boundingBox();
  const second = await days.nth(1).boundingBox();
  expect(second?.y).toBe(first?.y);
  expect(second && first && second.x > first.x + first.width).toBe(true);

  const day2 = days.nth(1).getByRole("textbox", { name: "Hours driven on day 2, in its section" });
  await expect(day2).toHaveValue("8");
  // Worked out from the hours when the input took focus, so typing on after a write that
  // lengthens the trip writes what the visitor means.
  await day2.fill("1");
  await expect(page).toHaveURL(/drive=8%2C1%2C8(&|$)/);
  await expect(days).toHaveCount(4);
  await day2.press("End");
  await day2.press(".");
  await day2.press("5");
  await expect(page).toHaveURL(/drive=8%2C1.5%2C8(&|$)/);
  await expect(day2).toBeFocused();
  await expect(day2).toHaveValue("1.5");
  const settings = await openSettings(page);
  await expect(settings.getByRole("textbox", { name: "Hours driven on day 2" })).toHaveValue("1.5");

  // Left blank, a day writes nothing and shows its hours again.
  await day2.fill("");
  await day2.blur();
  await expect(day2).toHaveValue("1.5");
  await expect(page).toHaveURL(/drive=8%2C1.5%2C8(&|$)/);
  expect(calls.routes).toBe(1);
});

/** Whether the first `perRow` days share a row and the next one starts below it. */
async function expectDaysPerRow(page: Page, perRow: number) {
  const days = daySections(page);
  const boxes = await Promise.all(
    Array.from({ length: perRow + 1 }, (_, index) => days.nth(index).boundingBox()),
  );
  const [first] = boxes;
  for (const box of boxes.slice(1, perRow)) expect(box?.y).toBe(first?.y);
  const next = boxes[perRow];
  expect(first && next && next.y >= first.y + first.height).toBe(true);
}

test("shows four days to a row on a wide screen, three on a narrower one", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=4`);
  await expect(daySections(page)).toHaveCount(7);
  await expectDaysPerRow(page, 4);

  await page.setViewportSize({ width: 1024, height: 800 });
  await expectDaysPerRow(page, 3);
});

test("lays the settings across the top of the page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const settings = await (await openSettings(page)).boundingBox();
  const routes = await page.getByRole("list", { name: trip.routes, exact: true }).boundingBox();
  const results = await stopsRegion(page).boundingBox();
  expect(settings && routes && settings.y + settings.height <= routes.y).toBe(true);
  // As wide as the results under it, which take the page's width but its padding.
  expect(settings?.width).toBe(results?.width);
  expect(settings?.width).toBeGreaterThan(1300);
});

test("splits a trip without stops from its results on a phone, keeping the input", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  const calls = await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await expect(stops(page)).toHaveCount(55);
  await expect(daySections(page)).toHaveCount(0);
  await expect(stopsRegion(page).getByRole("textbox")).toHaveAccessibleName(trip.dayHoursEvery);
  // Day 1's input, named for its day once the trip is split, when a leaving time comes first.
  const hours = stopsRegion(page)
    .getByRole("textbox", { name: /^Hours/ })
    .first();
  await expect(hours).toHaveValue("");
  await expect(hours).toHaveAttribute("placeholder", trip.dayHoursNonStop);

  await hours.fill("4");
  await expect(page).toHaveURL(/drive=4(&|$)/);
  await expect.poll(() => daySections(page).count()).toBeGreaterThan(3);
  await hours.press("End");
  await hours.press(".");
  await hours.press("5");
  await expect(page).toHaveURL(/drive=4.5(&|$)/);
  await expect(hours).toBeFocused();
  await expect(hours).toHaveValue("4.5");

  // Blank and Enter drive without stops again, still in the same input.
  await hours.fill("");
  await hours.press("Enter");
  await expect(page).not.toHaveURL(/drive=/);
  await expect(daySections(page)).toHaveCount(0);
  await expect(hours).toBeFocused();
  expect(calls.routes).toBe(1);
});

test("waits for typing to pause even when a keystroke leaves the hours as they were", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const addresses: string[] = [];
  page.on("framenavigated", (frame) => addresses.push(frame.url()));
  const day1 = (await openSettings(page)).getByRole("textbox", { name: "Hours driven on day 1" });
  await day1.fill("");
  // "6," reads as 6 h; each key comes before the pause after the last ends.
  await day1.pressSequentially("6,5", { delay: 150 });
  await expect(page).toHaveURL(/drive=6.5(&|$)/);
  expect(addresses.filter((address) => /drive=6(&|$)/.test(address))).toEqual([]);
});

test("lets hours typed in a day's section before going back give way to a later change", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.getByRole("link", { name: messages.views.route }).click();
  const day2 = daySections(page)
    .nth(1)
    .getByRole("textbox", { name: "Hours driven on day 2, in its section" });
  await day2.fill("4");
  await page.goBack();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.goForward();
  await expect(page).toHaveURL(/drive=8%2C4%2C8(&|$)/);

  // Changed in the settings, the section shows it and never writes its old text back.
  await (await openSettings(page))
    .getByRole("textbox", { name: "Hours driven on day 2" })
    .fill("6");
  await expect(page).toHaveURL(/drive=8%2C6%2C8(&|$)/);
  await expect(day2).toHaveValue("6");
  await page.waitForTimeout(1_000);
  await expect(page).toHaveURL(/drive=8%2C6%2C8(&|$)/);
});

test("never writes typed hours from a page the visitor went back to", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(stops(page)).toHaveCount(59);
  await page.getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.getByRole("link", { name: messages.views.route }).click();
  const day1 = (await openSettings(page)).getByRole("textbox", { name: "Hours driven on day 1" });
  await expect(day1).toHaveValue("8");
  await day1.fill("4");
  await page.goBack();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  // Neither the pause nor a blur on hiding the route writes and brings it back.
  await page.waitForTimeout(1_000);
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);

  await page.goForward();
  await expect(day1).toHaveValue("4");
  await expect(page).toHaveURL(/drive=4(&|$)/);
});

test("keeps the nights chosen while the trip's start and destination stay", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  const lyon = "night=Lyon%2CFrance%2C45.76%2C4.83";
  await page.goto(`${sharedTrip}&${lyon}`);
  await expect(stops(page)).toHaveCount(55);
  await page.reload();
  await expect(stops(page)).toHaveCount(55);
  await expect(page).toHaveURL(new RegExp(`${lyon}(&|$)`));

  // Swapped, the trip is the same road, so its nights stay.
  await openSettings(page);
  await page.getByRole("button", { name: trip.swap }).click();
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(/from=Lisbon.*to=Zagreb/);
  await expect(page).toHaveURL(new RegExp(`${lyon}(&|$)`));

  // A new destination is another trip; the swapped trip found folded the settings again.
  await openSettings(page);
  await page.getByRole("button", { name: "Clear Zagreb" }).click();
  await choose(page, trip.endSearch, "Oslo", "Choose Oslo, Norway");
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(/to=Oslo/);
  await expect(page).not.toHaveURL(/night=/);
});

/** The `night=` param for "City n" along the fake route, from the samples the page asked about
 * for towns, as the fake places it: 40% of the way from its sample to the next. */
async function cityNight(page: Page, number: number): Promise<string> {
  const asked = page.waitForRequest("**/api/towns");
  await page.goto(sharedTrip);
  const { samples } = (await asked).postDataJSON() as {
    samples: { latitude: number; longitude: number }[];
  };
  const [here, next] = [samples[number - 1], samples[number]];
  if (!here || !next) throw new Error("no such city on the fake route");
  const at = (from: number, to: number) => (from + 0.4 * (to - from)).toFixed(5);
  const place = `City ${number},Spain,${at(here.latitude, next.latitude)},${at(here.longitude, next.longitude)}`;
  return `night=${encodeURIComponent(place)}`;
}

test.describe("sleeping elsewhere", () => {
  const sleepNear = (page: Page) =>
    page.getByRole("button", { name: /^Sleep somewhere off the route near / });
  const sleepInstead = (page: Page) =>
    page.getByRole("button", { name: /^Sleep somewhere off the route instead of / });
  const dialog = (page: Page) => page.getByRole("dialog", { name: trip.sleepElsewhereTitle });
  // The dialog's status repeats the question a frame later, so match the shown one alone.
  const question = (page: Page, text: string | RegExp) =>
    dialog(page).locator("p:not([role=status])", { hasText: text });

  async function pickTown(page: Page, query: string, label: string) {
    await dialog(page).getByRole("searchbox", { name: trip.sleepElsewhereSearch }).fill(query);
    await dialog(page).getByRole("button", { name: label }).click();
  }

  /** Chooses the night at the fourth stop that can hold one, answering its name. */
  async function chooseANight(page: Page): Promise<string> {
    const moon = page.getByRole("button", { name: /^Spend a night at / }).nth(3);
    const name = ((await moon.getAttribute("aria-label")) ?? "").replace("Spend a night at ", "");
    await moon.click();
    await expect(page).toHaveURL(/night=/);
    return name;
  }

  /** The `night=` params for "Town n" along the fake route, on the samples the page asked about. */
  async function townNights(page: Page, numbers: number[]): Promise<string> {
    const asked = page.waitForRequest("**/api/towns");
    await page.goto(sharedTrip);
    const { samples } = (await asked).postDataJSON() as {
      samples: { latitude: number; longitude: number }[];
    };
    return numbers
      .map((number) => {
        const sample = samples[number - 1];
        if (!sample) throw new Error("no such town on the fake route");
        return `night=${encodeURIComponent(`Town ${number},Spain,${sample.latitude},${sample.longitude}`)}`;
      })
      .join("&");
  }

  test("never searches on Back or Escape", async ({ page }) => {
    await fakeOpenMeteo(page);
    const calls = await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    const address = page.url();
    await sleepNear(page).first().click();
    const search = dialog(page).getByRole("searchbox", { name: trip.sleepElsewhereSearch });
    await expect(search).toBeFocused();
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await expect(question(page, /^Pass through Cuneo and spend the night there\?/)).toBeVisible();
    await expect(dialog(page).getByRole("status")).toHaveText(
      /^Pass through Cuneo and spend the night there\?/,
    );
    await expect(dialog(page).getByRole("button", { name: trip.sleepElsewhereFind })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(search).toBeFocused();
    await expect(dialog(page).getByRole("status")).toHaveText("");
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await expect(dialog(page).getByRole("status")).not.toHaveText("");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(sleepNear(page).first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(search).toBeFocused();
    await expect(dialog(page).getByRole("status")).toHaveText("");
    await page.keyboard.press("Escape");
    expect(calls.routes).toBe(1);
    expect(page.url()).toBe(address);
  });

  test("passes a town off the route and ends a day there, after one new search", async ({
    page,
  }) => {
    await fakeOpenMeteo(page);
    const calls = await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    await sleepNear(page).nth(5).click();
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await dialog(page).getByRole("button", { name: trip.sleepElsewhereFind }).click();

    await expect(page).toHaveURL(/via=Cuneo/);
    await expect(routeCards(page)).toHaveCount(1);
    expect(calls.routes).toBe(2);
    expect(pointNames(calls.bodies.at(-1) ?? [])).toEqual(["Zagreb", "?", "Lisbon"]);
    expect(calls.bodies.at(-1)?.[1]).toMatchObject({ latitude: 44.39, longitude: 7.55 });
    const address = new URL(page.url()).searchParams;
    expect(address.getAll("night").map((night) => night.split(",")[0])).toEqual(["Cuneo"]);
    await expect(stopsRegion(page).getByText(/^Night in Cuneo/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Spend a night at Cuneo" })).toBeFocused();

    // A new page, so Back brings the trip before it back.
    await page.goBack();
    await expect(page).not.toHaveURL(/via=/);
    await expect(page).not.toHaveURL(/night=/);
    await expect(routeCards(page)).toHaveCount(2);
  });

  test("moves focus to the routes when the new search fails", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    await page.route("**/api/routes", (route) =>
      route.fulfill({ status: 503, json: { ok: false, error: "unavailable" } }),
    );
    await sleepNear(page).nth(5).click();
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await dialog(page).getByRole("button", { name: trip.sleepElsewhereFind }).click();

    await expect(page).toHaveURL(/via=Cuneo/);
    await expect(page.getByText(trip.unavailable)).toBeVisible();
    await expect(page.getByRole("region", { name: trip.routes })).toBeFocused();
  });

  test("moves focus to the night search when Back returns before the new route", async ({
    page,
  }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    // The new search never answers, so Back lands while it is on its way.
    await page.route("**/api/routes", () => undefined);
    const searching = page.waitForRequest("**/api/routes");
    await sleepNear(page).nth(5).click();
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await dialog(page).getByRole("button", { name: trip.sleepElsewhereFind }).click();
    await searching;

    await page.goBack();
    await expect(page).not.toHaveURL(/via=/);
    await expect(stops(page)).toHaveCount(55);
    await expect(page.getByRole("searchbox", { name: trip.nightSearch })).toBeFocused();
  });

  test("says a new search drops place changes not searched yet", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    await openSettings(page);
    await choose(page, trip.viaSearch, "Lyon", "Choose Lyon, France");
    await sleepNear(page).nth(5).click();
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await expect(
      question(
        page,
        "Pass through Cuneo and spend the night there? This searches the route shown again, dropping the changes to its places not searched yet.",
      ),
    ).toBeVisible();
  });

  test("refuses a town where the trip starts, keeping the night", async ({ page }) => {
    await fakeOpenMeteo(page);
    const calls = await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    const chosen = await chooseANight(page);
    const address = page.url();
    await page
      .getByRole("button", { name: `Sleep somewhere off the route instead of ${chosen}` })
      .click();
    await pickTown(page, "Zag", "Choose Zagreb, Croatia");
    await expect(question(page, /^Zagreb is where the trip starts or ends/)).toBeVisible();
    await expect(dialog(page).getByRole("button", { name: trip.sleepElsewhereChoose })).toHaveCount(
      0,
    );
    await expect(dialog(page).getByRole("button", { name: trip.sleepElsewhereFind })).toHaveCount(
      0,
    );
    await expect(dialog(page).getByRole("button", { name: trip.sleepElsewhereBack })).toBeFocused();
    await page.keyboard.press("Escape");
    expect(page.url()).toBe(address);
    expect(calls.routes).toBe(1);
  });

  test("replaces the night chosen at the stop pressed", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    const chosen = await chooseANight(page);
    await page
      .getByRole("button", { name: `Sleep somewhere off the route instead of ${chosen}` })
      .click();
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await dialog(page).getByRole("button", { name: trip.sleepElsewhereFind }).click();
    await expect(page).toHaveURL(/via=Cuneo/);
    const address = new URL(page.url()).searchParams;
    expect(address.getAll("night").map((night) => night.split(",")[0])).toEqual(["Cuneo"]);
  });

  test("offers it only on the chosen stops once every night is chosen, keeping the count", async ({
    page,
  }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    const numbers = [3, 17, 31, 44, 58, 72, 86, 99, 113, 127, 141, 154, 168, 182];
    await page.goto(`${sharedTrip}&${await townNights(page, numbers)}`);
    await expect(sleepInstead(page)).toHaveCount(14);
    await expect(sleepNear(page)).toHaveCount(0);
    await sleepInstead(page).nth(6).click();
    await pickTown(page, "Cun", "Choose Cuneo, Italy");
    await dialog(page).getByRole("button", { name: trip.sleepElsewhereFind }).click();
    await expect(page).toHaveURL(/via=Cuneo/);
    expect(new URL(page.url()).searchParams.getAll("night")).toHaveLength(14);
  });

  test("chooses a town on the route without searching", async ({ page }) => {
    await fakeOpenMeteo(page);
    const calls = await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(stops(page)).toHaveCount(55);
    const chosen = await chooseANight(page);
    await page
      .getByRole("button", { name: `Sleep somewhere off the route instead of ${chosen}` })
      .click();
    await pickTown(page, "Nar", "Choose Narbonne, France");
    await expect(question(page, /^Narbonne is on this route/)).toBeVisible();
    await dialog(page).getByRole("button", { name: trip.sleepElsewhereChoose }).click();
    await expect(page).toHaveURL(/night=Narbonne/);
    const address = new URL(page.url()).searchParams;
    expect(address.getAll("night").map((night) => night.split(",")[0])).toEqual(["Narbonne"]);
    expect(address.getAll("via")).toEqual([]);
    expect(calls.routes).toBe(1);
    await expect(page.getByRole("button", { name: "Spend a night at Narbonne" })).toBeFocused();

    // Chosen again from another stop, the town keeps its one night.
    await sleepNear(page).first().click();
    await pickTown(page, "Nar", "Choose Narbonne, France");
    await dialog(page).getByRole("button", { name: trip.sleepElsewhereChoose }).click();
    await expect(page.getByRole("button", { name: "Spend a night at Narbonne" })).toBeFocused();
    expect(
      new URL(page.url()).searchParams.getAll("night").map((night) => night.split(",")[0]),
    ).toEqual(["Narbonne"]);
  });
});

test("ends a day at a chosen night within its reach, from a shared link", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  const calls = await fakeRouteApi(page);
  const night = await cityNight(page, 36);
  const searched = calls.routes;
  await page.goto(`${sharedTrip}&drive=8&${night}`);
  await expect(daySections(page)).toHaveCount(4);
  expect(calls.routes).toBe(searched + 1);
  await expect(
    daySections(page)
      .first()
      .getByText(/^Night in /),
  ).toHaveText("Night in City 36 · leaves Sun 10:00");
  await expect(daySections(page).nth(1).getByRole("listitem").first()).toContainText("City 36");
  await expect(
    page.getByText("Nights at City 36; otherwise drives 8 h a day, each day leaving at 10:00."),
  ).toBeVisible();
  // A place far off the route says so instead.
  await page.goto(`${sharedTrip}&drive=8&${night}&night=Oslo%2CNorway%2C59.91%2C10.75`);
  await expect(
    page.getByText(/^Oslo is [\d,]+ km off this route, so no night is spent there/),
  ).toBeVisible();
  await expect(daySections(page)).toHaveCount(4);
});

test("splits a trip without stops at its chosen night, each day's hours setting every day", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  const night = await cityNight(page, 36);
  await page.goto(`${sharedTrip}&${night}`);
  await expect(daySections(page)).toHaveCount(2);
  await expect(page.getByText(/^Nights at City 36; otherwise driving without stops/)).toBeVisible();
  const first = daySections(page)
    .first()
    .getByRole("textbox", { name: "Hours per day, from day 1's section (blank: non-stop)" });
  const second = daySections(page)
    .nth(1)
    .getByRole("textbox", { name: "Hours per day, from day 2's section (blank: non-stop)" });
  await expect(first).toHaveValue("");
  await expect(second).toHaveValue("");

  await second.fill("6");
  await second.press("Enter");
  await expect(page).toHaveURL(/drive=6(&|$)/);
  await expect(page).toHaveURL(/night=City/);
  await expect(
    daySections(page)
      .first()
      .getByText(/^Night in /),
  ).toHaveText("Night in City 36 · leaves Sun 10:00");
});

const nightLine = (page: Page, day: number) =>
  daySections(page)
    .nth(day)
    .getByText(/^Night in /);

test("chooses a night's town from the stops, each day ending there, and drops it again", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  const calls = await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const byHours = [await nightLine(page, 0).textContent(), await nightLine(page, 1).textContent()];
  // Only towns and places chosen get the moon: not the start, the end or a km mark; every row's
  // name opens its forecast.
  for (const row of [
    stops(page).first(),
    stops(page).last(),
    stops(page).filter({ hasText: "Km 254" }),
  ]) {
    await expect(row.getByRole("button", { name: moon })).toHaveCount(0);
    await expect(row.getByRole("button", { name: /^Forecast for / })).toHaveCount(1);
  }

  const city36 = page.getByRole("button", { name: "Spend a night at City 36" });
  await expect(city36).toHaveAttribute("aria-pressed", "false");
  await city36.click();
  await expect(page).toHaveURL(/night=City\+36%2C/);
  await expect(nightLine(page, 0)).toHaveText("Night in City 36 · leaves Sun 10:00");
  await expect(city36).toHaveAttribute("aria-pressed", "true");
  await expect(city36).toHaveText(trip.nightChosen);
  await expect(daySections(page)).toHaveCount(4);

  // The settings' first row says where the day ends; its hours still set the days after.
  const settings = await openSettings(page);
  await expect(settings.getByText(/^Ends at City 36: 4 h \d+ min$/)).toBeVisible();
  const day1 = settings.getByRole("textbox", {
    name: "Hours driven on day 1, which ends at City 36",
  });
  await day1.fill("6");
  await day1.press("Enter");
  await expect(page).toHaveURL(/drive=6(&|$)/);
  await expect(nightLine(page, 0)).toHaveText("Night in City 36 · leaves Sun 10:00");
  await expect.poll(() => daySections(page).count()).toBeGreaterThan(4);

  await page.reload();
  await expect(nightLine(page, 0)).toHaveText("Night in City 36 · leaves Sun 10:00");
  await daySections(page)
    .first()
    .getByRole("button", { name: "Remove the night at City 36" })
    .click();
  await expect(page).not.toHaveURL(/night=/);
  await expect(nightLine(page, 0)).not.toHaveText(/City 36 /);
  expect(calls.routes).toBe(2);

  // Back to 8 h a day: choosing day 3's town, out of a day's reach from the start, keeps day 1
  // as the hours made it, and day 2 runs on to the town. Reloaded, the settings folded again.
  await openSettings(page);
  await settings.getByRole("textbox", { name: "Hours driven on day 1" }).fill("8");
  await expect(page).toHaveURL(/drive=8(&|$)/);
  await expect(nightLine(page, 0)).toHaveText(byHours[0] ?? "");
  const later = daySections(page)
    .nth(2)
    .getByRole("listitem")
    .nth(5)
    .getByRole("button", { name: moon });
  const name = (await later.getAttribute("aria-label"))?.replace("Spend a night at ", "") ?? "";
  await later.click();
  await expect(page).toHaveURL(/night=/);
  await expect(nightLine(page, 0)).toHaveText(byHours[0] ?? "");
  await expect(nightLine(page, 1)).toHaveText(new RegExp(`^Night in ${name} · leaves `));
  await expect(
    daySections(page)
      .nth(1)
      .getByText(/^Long day: /),
  ).toBeVisible();
});

test("runs day 1 on to day 2's first town chosen as its night, warning of the long day", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  await expect(
    daySections(page)
      .first()
      .getByText(/^Long day: /),
  ).toHaveCount(0);
  // Day 2 opens at day 1's night, about 8 h on; its second town after that, past 8 h and a tenth.
  const town = daySections(page).nth(1).getByRole("listitem").nth(2);
  const name = (await town.getByRole("button", { name: moon }).getAttribute("aria-label"))?.replace(
    "Spend a night at ",
    "",
  );
  await town.getByRole("button", { name: moon }).click();
  await expect(nightLine(page, 0)).toHaveText(new RegExp(`^Night in ${name} · leaves `));
  await expect(
    daySections(page)
      .first()
      .getByText(/^Long day: (8|9) h \d+ min driving$/),
  ).toBeVisible();
  const settings = await openSettings(page);
  await expect(settings.getByText(new RegExp(`^Ends at ${name}: (8|9) h \\d+ min$`))).toBeVisible();
});

test("keeps both nights chosen with two quick clicks", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const later = daySections(page)
    .nth(2)
    .getByRole("listitem")
    .nth(5)
    .getByRole("button", { name: moon });
  const name = (await later.getAttribute("aria-label"))?.replace("Spend a night at ", "") ?? "";
  // The address takes a moment to follow each click; the second lands before the first is in.
  await page.route(/_rsc=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.getByRole("button", { name: "Spend a night at City 36" }).click();
  await page.getByRole("button", { name: `Spend a night at ${name}` }).click();
  await expect(page).toHaveURL(
    new RegExp(`night=City\\+36%2C.*night=${name.replace(" ", "\\+")}%2C`),
  );
  await expect(nightLine(page, 0)).toHaveText("Night in City 36 · leaves Sun 10:00");
});

test("adds a night by search, saying why one off the route ends no day", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  await choose(page, trip.nightSearch, "Oslo", "Choose Oslo, Norway");
  await expect(page).toHaveURL(/night=Oslo/);
  const note = page.getByText(/^Oslo is [\d,]+ km off this route/);
  await expect(note).toBeVisible();
  await expect(daySections(page)).toHaveCount(4);
  await page.getByRole("button", { name: "Remove the night at Oslo" }).click();
  await expect(page).not.toHaveURL(/night=/);
  await expect(note).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: trip.nightSearch })).toBeFocused();
});

test("keeps focus near a night removed with the button that goes with it", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const city36 = page.getByRole("button", { name: "Spend a night at City 36" });
  const remove = { name: "Remove the night at City 36" };

  // From the day's foot, onto the town's moon.
  await city36.click();
  await expect(city36).toHaveAttribute("aria-pressed", "true");
  await daySections(page).first().getByRole("button", remove).click();
  await expect(page).not.toHaveURL(/night=/);
  await expect(city36).toBeFocused();

  // From the settings' row, onto that day's hours.
  await city36.click();
  const settings = await openSettings(page);
  await settings.getByRole("button", remove).click();
  await expect(page).not.toHaveURL(/night=/);
  await expect(settings.getByRole("textbox", { name: "Hours driven on day 1" })).toBeFocused();

  // A night's own stop goes with its moon: into the search for another.
  const night = await cityNight(page, 37);
  await page.goto(`${sharedTrip}&spacing=200&${night}`);
  const city37 = page.getByRole("button", { name: "Spend a night at City 37" });
  await expect(city37).toHaveAttribute("aria-pressed", "true");
  await city37.click();
  await expect(page).not.toHaveURL(/night=/);
  await expect(page.getByRole("searchbox", { name: trip.nightSearch })).toBeFocused();
});

test("keeps a chosen night as the spacing changes, listing it on its own where no town is", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  const night = await cityNight(page, 37);
  await page.goto(`${sharedTrip}&${night}`);
  await expect(nightLine(page, 0)).toHaveText("Night in City 37 · leaves Sun 10:00");
  await openSettings(page);
  const spacing = page.getByRole("slider", { name: trip.spacing });
  await spacing.focus();
  await page.keyboard.press("End");
  await expect(page).toHaveURL(/spacing=200/);
  await expect(nightLine(page, 0)).toHaveText("Night in City 37 · leaves Sun 10:00");
  await expect(page.getByRole("button", { name: "Spend a night at City 37" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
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
  /** Closed in the page, the dialog takes its history entry back a moment later. */
  const entryGone = (page: Page) =>
    expect.poll(() => page.evaluate(() => window.history.state?.townDialog)).toBeUndefined();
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

  test("scrolls a phone's dialog to a later day's marked card", async ({ page }) => {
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
    const dialog = page.getByRole("dialog");
    const card = dialog.getByRole("button", { name: /^Details for Dec 22, 2026, Arrive / });
    await expect(card).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole("button", { name: messages.town.close })).toBeFocused();
  });

  test("opens the start without a km or arrival to tell", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=none`);
    await townButton(page, "Zagreb").click();
    const dialog = page.getByRole("dialog", { name: "Zagreb" });
    await expect(dialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
    // Only its country, and the fixture's clock (UTC) noted.
    await expect(dialog).toHaveAccessibleDescription(
      `Croatia ${messages.town.hoursIn.replace("{offset}", "UTC")}`,
    );
  });

  test("opens a km mark like a town", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await townButton(page, "Km 255").click();
    const dialog = page.getByRole("dialog", { name: "Km 255" });
    await expect(
      dialog.getByText("A point on the route 255 km from the start, no town near"),
    ).toBeVisible();
  });

  test("marks a night's leaving hour on the next morning", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&drive=8`);
    await expect(daySections(page)).toHaveCount(4);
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

  test("marks no hour without a departure", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(`${sharedTrip}&depart=none`);
    await townButton(page, "City 4").click();
    const dialog = page.getByRole("dialog", { name: "City 4" });
    await expect(dialog.getByRole("button", { name: /^Details for Dec/ })).toHaveCount(4);
    await expect(markedCards(dialog)).toHaveCount(0);
    await expect(dialog).toHaveAccessibleDescription(new RegExp(messages.town.noDeparture));
  });

  test("keeps the dialog while the route goes, and doesn't bring it back", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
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

    await page.evaluate(() => window.history.back());
    await expect(townButton(page, "City 4")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("closes the dialog when the page is left and shown again", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await withCities(page, [lisbon]);
    // Reached in the app, so the route page is kept, hidden, while Compare shows.
    await page.goto(sharedTrip);
    await page.getByRole("link", { name: messages.views.compare }).click();
    await expect(page).toHaveURL(/\/compare(\?.*)?$/);
    await page.getByRole("link", { name: messages.views.route }).click();
    await townButton(page, "City 4").click();
    await expect(page.getByRole("dialog", { name: "City 4" })).toBeVisible();

    // Past the dialog's own entry, as Back would close the dialog first.
    await page.evaluate(() => window.history.go(-2));
    await expect(page).toHaveURL(/\/compare(\?.*)?$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Forecast for Lisbon" }).click();
    await expect(page.getByRole("dialog", { name: "Lisbon" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await entryGone(page);

    await page.getByRole("link", { name: messages.views.route }).click();
    await expect(townButton(page, "City 4")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // No scroll lock or inert marking left by a modal that went away with its page hidden.
    const locks = await page.evaluate(() => [
      document.documentElement.style.overflowY,
      document.body.style.overflowY,
    ]);
    expect(locks).not.toContain("hidden");
    await expect(page.locator("[data-base-ui-inert]")).toHaveCount(0);
  });
});
