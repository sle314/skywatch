import type { Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import {
  choose,
  daySections,
  nightLine,
  openSettings,
  routeStatus,
  saveDialog,
  saveRoute,
  sharedTrip,
  stops,
  stopsRegion,
  trip,
  viewTab,
} from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The first and last UTC day a route forecast request fills: it asks a local day either side,
 * to cover them in any time zone. */
const filledDays = (url: URL) => ({
  start: Date.parse(url.searchParams.get("start_date") ?? "") + DAY_MS,
  end: Date.parse(url.searchParams.get("end_date") ?? "") - DAY_MS,
});

/** Each place and UTC day the route forecast requests filled, as "latitude,longitude@date". */
function placeDays(urls: URL[]): Set<string> {
  const asked = new Set<string>();
  for (const url of urls) {
    const longitudes = (url.searchParams.get("longitude") ?? "").split(",");
    const { start, end } = filledDays(url);
    const dates = Array.from({ length: (end - start) / DAY_MS + 1 }, (_, day) =>
      new Date(start + day * DAY_MS).toISOString().slice(0, 10),
    );
    (url.searchParams.get("latitude") ?? "").split(",").forEach((latitude, index) => {
      for (const date of dates) asked.add(`${latitude},${longitudes[index]}@${date}`);
    });
  }
  return asked;
}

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

test("moves a part of each stop's row into its details, kept for the next visit", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  const country = stops(page).first().getByText("Croatia", { exact: true });
  await expect(country).toBeVisible();
  await stopsRegion(page).getByRole("button", { name: trip.rowFieldsButton }).click();
  await page.getByRole("checkbox", { name: trip.rowFieldLabels.country }).click();
  // Altitude on the row asks the road's heights, as ticking it in the graphs does.
  await page.getByRole("checkbox", { name: trip.rowFieldLabels.altitude, exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(country).toBeHidden();
  await expect(stops(page).first()).toContainText("250 m");
  await stops(page).first().getByRole("button", { name: "Details for Zagreb" }).click();
  await expect(stops(page).first().getByText("Croatia", { exact: true })).toBeVisible();
  await page.reload();
  await expect(stops(page).first().getByText("From start", { exact: true })).toBeAttached();
  await expect(stops(page).first().getByText("Croatia", { exact: true })).toBeHidden();
  await stopsRegion(page).getByRole("button", { name: trip.rowFieldsButton }).click();
  await expect(page.getByRole("checkbox", { name: trip.rowFieldLabels.country })).not.toBeChecked();
});

/** Ticks or unticks the graphs' Altitude box, then goes back to the days. */
async function toggleAltitude(page: Page) {
  await viewTab(page, trip.tabGraphs).click();
  await page
    .getByRole("figure")
    .filter({ hasText: trip.graph })
    .getByRole("checkbox", { name: trip.graphAltitude })
    .click();
  await viewTab(page, trip.tabDays).click();
}

test("asks the road's heights once Altitude is ticked, and keeps them", async ({ page }) => {
  const calls = await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  // Seen as the browser sends them, as the fake's count lags a request still being routed.
  let heightsAsked = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/v1/elevation") heightsAsked++;
  });
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  await expect(stops(page).first()).toContainText("From start0 km");
  // Once the route's weather is in, a load asking heights by itself would have asked them too.
  await expect(stops(page).first()).toContainText("°");
  await expect(routeStatus(page).getByText(trip.loadingForecast)).toHaveCount(0);
  await expect(stops(page).first()).not.toContainText("Altitude");
  expect(heightsAsked).toBe(0);
  await toggleAltitude(page);
  // Zagreb, at the road's start, 250 m up, told in its details.
  await expect(stops(page).first()).toContainText("From start0 kmAltitude250 m");
  const details = stops(page).first().getByRole("button", { name: "Details for Zagreb" });
  const distance = stops(page).first().getByText("From start", { exact: true });
  await expect(distance).toBeHidden();
  await details.click();
  await expect(details).toHaveAttribute("aria-expanded", "true");
  await expect(distance).toBeVisible();
  await expect(routeStatus(page).getByText(trip.loadingHeights)).toHaveCount(0);
  // The route's 91 points fit one request, asked once whatever the hours.
  expect(calls.elevations).toBe(1);
  await daySections(page)
    .first()
    .getByRole("textbox", { name: "Hours driven on day 1, in its section" })
    .fill("6");
  await expect(page).toHaveURL(/drive=6%2C8(&|$)/);
  // The days drawn again for the new hours, the heights still there.
  await expect(daySections(page).first()).not.toContainText("7 h 59 min driving");
  await expect(stops(page).first()).toContainText("Altitude250 m");
  // Kept in the browser: a reload asks no heights, nor does unticking lose them.
  await page.reload();
  await expect(stops(page).first()).toContainText("Altitude250 m");
  await toggleAltitude(page);
  await expect(stops(page).first()).toContainText("Altitude250 m");
  await page.reload();
  await expect(stops(page).first()).toContainText("Altitude250 m");
  expect(calls.elevations).toBe(1);
});

test("says when the road's heights can't be loaded, and tries again", async ({ page }) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  let failing = true;
  await page.route("https://api.open-meteo.com/v1/elevation?*", (route) =>
    failing ? route.fulfill({ status: 500, body: "{}" }) : route.fallback(),
  );
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  await toggleAltitude(page);
  const failed = routeStatus(page).getByText(trip.heightsFailed);
  await expect(failed).toBeVisible();
  // The stops are still listed, without heights.
  await expect(stops(page).first()).toBeVisible();
  await expect(stopsRegion(page).getByText("Altitude", { exact: true })).toHaveCount(0);
  failing = false;
  await failed.locator("..").getByRole("button", { name: trip.retry }).click();
  await expect(failed).toHaveCount(0);
  await expect(stops(page).first()).toContainText("Altitude250 m");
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
  await expect(nightLine(page, 1)).toHaveText(/ · leaves Tue 10:00$/);
  await expect(
    page.getByText("Drives 8 h a day, leaving at 10:00 unless a day says otherwise."),
  ).toBeVisible();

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

test("spreads the driving over the days asked in the starting form, once the route is found", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto("/");
  await choose(page, trip.startSearch, "Zagreb", "Choose Zagreb, Croatia");
  await choose(page, trip.endSearch, "Lisbon", "Choose Lisbon, Portugal");
  await page.getByRole("textbox", { name: trip.travelDaysInput }).fill("3");
  await page.getByRole("button", { name: trip.travelDaysSpread }).click();
  await expect(
    page.getByText("The hours are spread over 3 days once the route is found"),
  ).toBeVisible();
  await page.getByRole("button", { name: trip.find }).click();

  await expect(daySections(page)).toHaveCount(3);
  const spreadHours = /drive=(\d+(?:\.5)?)%2C\1%2C\1(&|$)/;
  await expect(page).toHaveURL(spreadHours);
  const hours = spreadHours.exec(page.url())?.[1] ?? "";
  // Find folds the form once the routes are found, as without a spread.
  await expect(page.getByRole("button", { name: trip.editTrip })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  const settings = await openSettings(page);
  for (const day of [1, 2, 3]) {
    await expect(settings.getByRole("textbox", { name: `Hours driven on day ${day}` })).toHaveValue(
      hours,
    );
  }
  // The rows stay the visitor's to change.
  const day2 = settings.getByRole("textbox", { name: "Hours driven on day 2" });
  await day2.fill("6");
  await day2.press("Enter");
  const escaped = hours.replace(".", "\\.");
  await expect(page).toHaveURL(new RegExp(`drive=${escaped}%2C6%2C${escaped}(&|$)`));
});

test("asks nothing again for hours per day seen before, nor the advice for the trip's days, nor after a reload", async ({
  page,
}) => {
  const openMeteo = await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  const loading = routeStatus(page).getByText(trip.loadingForecast);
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

  const tripEnd = Math.max(...openMeteo.routeForecasts.map((url) => filledDays(url).end));
  const tripRequests = openMeteo.routeForecasts.length;
  await page.getByRole("button", { name: trip.adviseButton }).click();
  await expect(
    page.getByRole("region", { name: trip.advice }).getByText(/gives the best weather/),
  ).toBeVisible();
  const advice = openMeteo.routeForecasts.slice(tripRequests);
  expect(advice.length).toBeGreaterThan(0);
  for (const url of advice) {
    expect(filledDays(url).start).toBeGreaterThan(tripEnd);
  }

  // Kept in this tab for 30 minutes, so a reload asks the trip's forecast nothing again.
  const beforeReload = openMeteo.routeForecasts.length;
  await page.reload();
  await expect(stops(page).first()).toContainText("Clear");
  await expect(loading).toHaveCount(0);
  expect(openMeteo.routeForecasts.length).toBe(beforeReload);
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

test("joins a day to the day before from its header, the joined day's hours covering both", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  // 6 h a day, so days 1 and 2 together stay within a day's 16 h.
  await page.goto(`${sharedTrip}&drive=6`);
  await expect(stops(page).last()).toContainText("Lisbon");
  const before = await daySections(page).count();
  await daySections(page)
    .nth(1)
    .getByRole("button", { name: /^Join day 1 and day 2 into one, dropping the night in / })
    .click();
  await expect(daySections(page)).toHaveCount(before - 1);
  // Day 1 drives both days' hours; day 2 on keep their 6 h.
  await expect(page).toHaveURL(/drive=12(\.5)?%2C6(&|$)/);
  const day1 = daySections(page)
    .first()
    .getByRole("textbox", { name: "Hours driven on day 1, in its section" });
  await expect(day1).toHaveValue(/^12(\.5)?$/);
  await expect(day1).toBeFocused();
  await page.reload();
  await expect(daySections(page)).toHaveCount(before - 1);
});

test("shows four days to a row on a wide screen, three on a narrower one, one on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=4`);
  await expect(daySections(page)).toHaveCount(7);
  await expectDaysPerRow(page, 4);

  await page.setViewportSize({ width: 1024, height: 800 });
  await expectDaysPerRow(page, 3);

  await page.setViewportSize({ width: 390, height: 844 });
  const first = await daySections(page).first().boundingBox();
  const second = await daySections(page).nth(1).boundingBox();
  expect(first && second && second.y >= first.y + first.height).toBe(true);
  expect(first?.x).toBe(second?.x);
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
  await expect(stopsRegion(page).getByRole("textbox", { name: /^Hours/ })).toHaveAccessibleName(
    trip.dayHoursEvery,
  );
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
