import type { Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { expectFitsCards, useLargeFont } from "./large-font";
import { fakeOpenMeteo } from "./open-meteo";
import {
  choose,
  daySections,
  openSettings,
  pointNames,
  routeCards,
  routeStatus,
  sharedTrip,
  stops,
  stopsRegion,
  summaryLine,
  trip,
  viewTab,
} from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

const spacingValue = (page: Page, text: string) =>
  page.getByRole("region", { name: trip.settings }).getByText(text, { exact: true });

/** The places to pass listed in the form, in order. */
const viaChips = (page: Page) => page.getByRole("list", { name: trip.via }).getByRole("listitem");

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
  // One day driven straight through is one section, named in its heading.
  await expect(daySections(page).first()).toContainText("Sat, Dec 19");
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
  await expect(end).toContainText("Lisbon");
  // Each stop by its own clock: Portugal keeps an hour behind the start's, which it also gives.
  // 25 h 40 min of driving and, by default, twelve 15 min breaks.
  await expect(end).toContainText("13:40");
  await expect(end).toContainText("Other time zone: 14:40 in Zagreb");
  await expect(start).not.toContainText("Other time zone");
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

  // Refresh asks the forecast again, however recently it was asked, and nothing else; the
  // forecast shown stays meanwhile.
  await page.getByRole("button", { name: trip.refreshForecast }).click();
  await expect.poll(() => openMeteo.forecasts).toBeGreaterThan(forecastRequests);
  await expect(stops(page)).toHaveCount(55);
  await expect(page.getByText(trip.loadingForecast)).toHaveCount(0);
  await expect(stops(page).first()).toContainText("Clear");
  expect(calls).toMatchObject({ routes: 1, towns: 4 });
});

test("folds the settings into one line once routes are found", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto("/");
  const settings = page.getByRole("region", { name: trip.settings });
  const edit = page.getByRole("button", { name: trip.editTrip, exact: true });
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
  // A click anywhere on the line opens it too: Edit lies over it, so the click lands on Edit.
  await summaryLine(page).click({ position: { x: 5, y: 5 }, force: true });
  await expect(settings).toBeVisible();
});

test("fits the folded settings, the tabs and the stops on a 360 px phone set to a large font", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(sharedTrip);
  await useLargeFont(page);
  await expect(stops(page).first()).toBeVisible();
  const summary = page.getByRole("button", { name: trip.editTrip, exact: true }).locator("..");
  const tabs = page.getByRole("tablist");
  await expectFitsCards(page, summary.or(tabs).or(stopsRegion(page)));
  // However the tabs wrap, the lowest stays above the tab's content rather than running over it.
  const lowest = Math.max(
    ...(await tabs
      .getByRole("tab")
      .evaluateAll((all) => all.map((tab) => tab.getBoundingClientRect().bottom))),
  );
  const panel = await page.getByRole("tabpanel").boundingBox();
  expect(lowest).toBeLessThanOrEqual(panel?.y ?? 0);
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
  const edit = page.getByRole("button", { name: trip.editTrip, exact: true });
  await edit.click();
  await expect(settings).toHaveCount(0);
  await expect(page.getByRole("main").getByText(/ · changes not searched yet$/)).toBeVisible();
});

test("reorders, removes and swaps places to pass, focus following", async ({ page }) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  await page.goto(
    `${sharedTrip}&via=Oslo%2CNorway%2C59.91273%2C10.74609&via=Lyon%2CFrance%2C45.74846%2C4.84671`,
  );
  await expect(routeCards(page)).toHaveCount(1);
  expect(pointNames(calls.bodies.at(-1) ?? [])).toEqual(["Zagreb", "Oslo", "Lyon", "Lisbon"]);
  const names = await stops(page).allTextContents();
  const at = (name: string) => names.findIndex((text) => text.includes(name));
  expect(at("Oslo")).toBeGreaterThan(0);
  expect(at("Lyon")).toBeGreaterThan(at("Oslo"));
  await openSettings(page);
  await choose(page, trip.viaSearch, "Zag", "Choose Zagreb, Croatia");
  await expect(page.getByRole("searchbox", { name: trip.viaSearch })).toBeFocused();
  await expect(viaChips(page)).toHaveText([/Oslo/, /Lyon/, /Zagreb/]);
  await expect(page.getByRole("status").filter({ hasText: "Zagreb added, 3 of 3" })).toBeAttached();
  // Oslo, first, has no Move up; after Oslo's Remove come Lyon's name, to change it, and Move up.
  await expect(page.getByRole("button", { name: "Move Oslo up" })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove Oslo" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Change Lyon, France" })).toBeFocused();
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

  await choose(page, trip.viaSearch, "Lyon", "Choose Lyon, France");
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await page.getByRole("button", { name: "Remove Oslo" }).first().click();
  await page.getByRole("button", { name: "Remove Oslo" }).click();
  await expect(viaChips(page)).toHaveText([/Lyon/]);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { said: string[] }).said.filter(Boolean)))
    .toEqual([
      "Zagreb removed",
      "Oslo removed",
      "Lyon added, 1 of 1",
      "Oslo added, 2 of 2",
      "Oslo added, 3 of 3",
      "Oslo removed",
      "Oslo removed",
    ]);

  // A click on a place to pass swaps it for a search in its place; Escape keeps the place.
  await page.getByRole("button", { name: "Change Lyon, France" }).click();
  const instead = page.getByRole("searchbox", { name: "Pass another place instead of Lyon…" });
  await expect(instead).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(viaChips(page)).toHaveText([/Lyon/]);
  await expect(page.getByRole("button", { name: "Change Lyon, France" })).toBeFocused();
  await page.getByRole("button", { name: "Change Lyon, France" }).click();
  await choose(page, "Pass another place instead of Lyon…", "Zag", "Choose Zagreb, Croatia");
  await expect(viaChips(page)).toHaveText([/Zagreb/]);
  // The start is Zagreb too, so its own Change button is left out.
  const changeZagreb = page
    .getByRole("list", { name: trip.via })
    .getByRole("button", { name: "Change Zagreb, Croatia" });
  await expect(changeZagreb).toBeFocused();
  await changeZagreb.click();
  await choose(page, "Pass another place instead of Zagreb…", "Lyon", "Choose Lyon, France");
  await expect(viaChips(page)).toHaveText([/Lyon/]);

  // The page opened passing Oslo then Lyon, so this search's order is new.
  await choose(page, trip.viaSearch, "Oslo", "Choose Oslo, Norway");
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(/via=Lyon.*via=Oslo/);
  expect(new URL(page.url()).searchParams.getAll("via")).toHaveLength(2);
  await expect
    .poll(() => pointNames(calls.bodies.at(-1) ?? []))
    .toEqual(["Zagreb", "Lyon", "Oslo", "Lisbon"]);

  // Swapping the ends swaps the places to pass round with them.
  await openSettings(page);
  await page.getByRole("button", { name: trip.swap }).click();
  await expect(viaChips(page)).toHaveText([/Oslo, Norway/, /Lyon, France/]);
  await page.getByRole("button", { name: trip.find }).click();
  await expect(page).toHaveURL(/from=Lisbon/);
  await expect
    .poll(() => pointNames(calls.bodies.at(-1) ?? []))
    .toEqual(["Lisbon", "Oslo", "Lyon", "Zagreb"]);
});

test("warns past 5 places to pass, still finding the route through them all", async ({ page }) => {
  await fakeOpenMeteo(page);
  const calls = await fakeRouteApi(page);
  const via = (place: string) => `&via=${encodeURIComponent(place)}`;
  await page.goto(
    sharedTrip +
      [
        "Oslo,Norway,59.91273,10.74609",
        "Lyon,France,45.74846,4.84671",
        "Milan,Italy,45.46427,9.18951",
        "Vienna,Austria,48.20849,16.37208",
        "Munich,Germany,48.13743,11.57549",
      ]
        .map(via)
        .join(""),
  );
  await expect(routeCards(page)).toHaveCount(1);
  await openSettings(page);
  await expect(viaChips(page)).toHaveCount(5);
  const warning = page.getByRole("status").filter({ hasText: trip.viasComplicated });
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
  await expect(page).toHaveURL(/via=Bern/);
  await expect
    .poll(() => pointNames(calls.bodies.at(-1) ?? []))
    .toEqual(["Zagreb", "Oslo", "Lyon", "Milan", "Vienna", "Munich", "Bern", "Lisbon"]);
  await expect(routeCards(page)).toHaveCount(1);
});

test("puts focus on the routes when Edit, a tool beside them or a tab goes with them", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  const hold = () => {};
  const controls = [
    ["button", trip.editTrip],
    ["button", trip.saveList],
    ["tab", trip.tabGraphs],
  ] as const;
  for (const [role, name] of controls) {
    await page.unroute("**/api/routes", hold);
    await page.goto(sharedTrip);
    const control = page.getByRole(role, { name, exact: true });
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

test("keeps the settings open while searching, and after a search route planning isn't set up for", async ({
  page,
}) => {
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
  await expect(page.getByRole("button", { name: trip.editTrip, exact: true })).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  const failing = await page.context().newPage();
  await fakeOpenMeteo(failing);
  await fakeRouteApi(failing, { routesError: "notConfigured" });
  await failing.goto(sharedTrip);
  await expect(failing.getByRole("main").getByRole("alert")).toHaveText(trip.notConfigured);
  await expect(failing.getByRole("region", { name: trip.settings })).toBeVisible();
  await expect(failing.getByRole("button", { name: trip.editTrip, exact: true })).toHaveCount(0);
  await expect(failing.getByRole("button", { name: trip.retry })).toHaveCount(0);
  await expect(routeCards(failing)).toHaveCount(0);
});

test("lists places by km when towns can't be looked up, and retries", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page, { failTownsOnce: true });
  await page.goto(sharedTrip);
  await expect(routeStatus(page)).toContainText(trip.townsFailed);
  await expect(stops(page)).toHaveCount(55);
  await expect(stops(page).nth(1)).toContainText("Km 50");
  await expect(stops(page).nth(1)).toContainText("Clear");
  // The km marks' forecast loads, so the whole route is drawn, not said to lie past the forecast.
  await viewTab(page, trip.tabGraphs).click();
  await expect(
    page.getByRole("tabpanel", { name: trip.tabGraphs }).getByRole("figure"),
  ).toBeVisible();
  await expect(page.getByText(trip.graphNoForecast)).toHaveCount(0);
  // The retry sits under the tab list, so any tab can ask again.
  await routeStatus(page).getByRole("button", { name: trip.retry }).click();
  await expect(routeStatus(page)).toHaveText("");
  await viewTab(page, trip.tabDays).click();
  await expect(stops(page).nth(1)).toContainText("City 4");
});
