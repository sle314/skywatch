import type { Locator, Page } from "@playwright/test";
import { allForecastDays, routePlacesPerRequest } from "../src/weather/open-meteo.helpers";
import { expect, flushAndClose, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import {
  daySections,
  openSettings,
  routeCards,
  routeStatus,
  saveDialog,
  sharedTrip,
  stops,
  stopsRegion,
  summaryLine,
  trip,
  viewTab,
} from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

test("a shared trip loads by itself, and says where the forecast ends, in the whole route's chart too", async ({
  page,
}) => {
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

  // A trip wholly past the forecast says so on the Graphs tab.
  await page.goto(`${sharedTrip}&depart=2026-12-30T10%3A00`);
  await expect(stops(page).last()).toContainText(trip.beyond);
  await viewTab(page, trip.tabGraphs).click();
  await expect(page.getByText(trip.graphNoForecast)).toBeVisible();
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

test("draws the rain and temperature along the way, with a table, and the weather now without a departure", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  // Leaving Sun 12:00, the stops reached after Mon 01:00 (00:00 UTC) are in the fixture's rain.
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  const graph = page.getByRole("figure").filter({ hasText: trip.graph });
  const graphsTab = viewTab(page, trip.tabGraphs);
  await expect(stops(page).last()).toContainText("2.4 mm");
  // The days show first, the graphs on their own tab.
  await expect(graph).toHaveCount(0);
  await expect(graphsTab).toHaveAttribute("aria-selected", "false");
  await graphsTab.click();
  await expect(graphsTab).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/view=graphs/);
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

  // The road's altitude shows once ticked, under the weather, named in the drawing's description
  // too; rain unticked leaves its panel out, the table still whole.
  const altitude = graph.getByRole("checkbox", { name: trip.graphAltitude });
  await expect(altitude).not.toBeChecked();
  await expect(drawing.getByText(trip.graphAltitude, { exact: true })).toHaveCount(0);
  await altitude.click();
  await expect(altitude).toBeChecked();
  await expect(drawing.getByText(trip.graphAltitude, { exact: true })).toBeVisible();
  await expect(drawing).toHaveAccessibleName(
    /The road runs between [\d,]+ and [\d,]+ m above sea level$/,
  );
  const rain = graph.getByRole("checkbox", { name: trip.graphRain });
  await rain.click();
  await expect(drawing.getByText(trip.graphRain, { exact: true })).toHaveCount(0);
  await expect(drawing.getByText(trip.graphTemperature, { exact: true })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: trip.graphRain, exact: true })).toHaveCount(
    1,
  );
  // The choice outlasts a reload, as does the tab.
  await page.reload();
  await expect(graphsTab).toHaveAttribute("aria-selected", "true");
  await expect(rain).not.toBeChecked();
  await expect(altitude).toBeChecked();
  await rain.click();
  await altitude.click();
  await expect(drawing).toHaveAccessibleName(summary);

  // Without a departure: every stop's weather at 09:00 (08:00 UTC, clear), by km from the start.
  await openSettings(page);
  await page.getByRole("checkbox", { name: trip.timed }).uncheck();
  await expect(page).toHaveURL(/depart=none/);
  await expect(graphsTab).toHaveAttribute("aria-selected", "true");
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
  await viewTab(page, trip.tabDays).click();
  await expect(stops(page)).toHaveCount(55);
  await expect(stopsRegion(page)).not.toContainText(/\d mm/);
});

test("keeps the Graphs tab open as the route and spacing change", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  const graph = page.getByRole("figure").filter({ hasText: trip.graph });
  const graphsTab = viewTab(page, trip.tabGraphs);
  const advise = page.getByRole("button", { name: trip.adviseButton });
  const save = page.getByRole("button", { name: trip.saveList });
  await graphsTab.click();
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
    Promise.all([advise, save, graphsTab].map((control) => control.boundingBox()));
  const before = await boxes();
  await routeCards(page).nth(1).click();
  await expect(advise).toHaveAttribute("aria-disabled", "true");
  expect(await boxes()).toEqual(before);
  listTowns();
  await expect(graph).toBeVisible();
  await viewTab(page, trip.tabDays).click();
  await expect(stops(page).last()).toContainText("2,811 km");
  await graphsTab.click();
  await save.click();
  await expect(saveDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");

  await openSettings(page);
  await page.getByRole("slider", { name: trip.spacing }).focus();
  await page.keyboard.press("End");
  await expect(page).toHaveURL(/spacing=200/);
  await expect(graphsTab).toHaveAttribute("aria-selected", "true");
  await expect(graph).toBeVisible();
  await viewTab(page, trip.tabDays).click();
  await expect(stopsRegion(page).getByText(/, one about every 200 km$/)).toBeVisible();
});

test("keeps the open tab in the address, Back and forward moving between tabs", async ({
  page,
}) => {
  const calls = await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00`);
  const daysTab = viewTab(page, trip.tabDays);
  const graphsTab = viewTab(page, trip.tabGraphs);
  await expect(daysTab).toHaveAttribute("aria-selected", "true");
  await expect(stops(page).last()).toContainText("2.4 mm");
  const forecasts = calls.forecasts;
  await graphsTab.click();
  const temperature = page.getByRole("checkbox", { name: trip.graphTemperature });
  await temperature.focus();
  // Back closes the tab under the focus, which goes to the tab now open.
  await page.goBack();
  await expect(daysTab).toHaveAttribute("aria-selected", "true");
  await expect(daysTab).toBeFocused();
  await expect(page).not.toHaveURL(/view=/);
  await page.goForward();
  await expect(graphsTab).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/view=graphs/);
  // Only the tab changed, not the trip: no forecast was asked again.
  expect(calls.forecasts).toBe(forecasts);
  // Back to the earlier tab is back to the trip as it was then: the route picked since goes.
  await routeCards(page).nth(1).click();
  await expect(page).toHaveURL(/route=1.*view=graphs|view=graphs.*route=1/);
  await page.goBack();
  await expect(daysTab).toHaveAttribute("aria-selected", "true");
  await expect(page).not.toHaveURL(/route=1/);
  // New trip forgets the tab with the trip.
  await openSettings(page);
  await page.getByRole("button", { name: trip.newTrip }).click();
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await expect(page).not.toHaveURL(/view=/);
});

test("tells the route's loading and failure in one live region under the tabs", async ({
  page,
}) => {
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
  const note = routeStatus(page);
  await expect(note).toContainText(trip.loadingForecast);
  // Marked, so a new element taking its place would fail the check below.
  await note.evaluate((element) => element.setAttribute("data-first", ""));
  answer();
  await expect(note).toContainText(trip.forecastFailed);
  await expect(note).not.toContainText(trip.loadingForecast);
  await expect(note).toHaveAttribute("data-first", "");
  // The same on every tab, above them.
  await viewTab(page, trip.tabMap).click();
  await expect(note).toContainText(trip.forecastFailed);
  await expect(note).toHaveAttribute("data-first", "");
});

test("puts the settings on top, the routes and their tools in one row, the days in the first screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  const routes = await page.getByRole("list", { name: trip.routes, exact: true }).boundingBox();
  for (const name of [trip.adviseButton, trip.saveList]) {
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

  // The settings lie across the top, as wide as the results under them, which take the page's
  // width but its padding.
  const settings = await (await openSettings(page)).boundingBox();
  const routesOpen = await page.getByRole("list", { name: trip.routes, exact: true }).boundingBox();
  const results = await stopsRegion(page).boundingBox();
  expect(settings && routesOpen && settings.y + settings.height <= routesOpen.y).toBe(true);
  expect(settings?.width).toBe(results?.width);
  expect(settings?.width).toBeGreaterThan(1300);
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
    await expect(routeStatus(page)).toContainText(trip.forecastFailed);
    await expect(highlightGroup(page)).toHaveCount(0);
  });

  test("marks the highlighted stops on each day's strip and the graphs", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(highlighted);
    await expect(daySections(page)).toHaveCount(4);
    await expect(stopsRegion(page).locator("[data-mark]")).toHaveCount(0);

    for (const kind of [trip.highlight.rain, trip.highlight.wind])
      await highlightGroup(page).getByRole("checkbox", { name: kind, exact: true }).check();
    // Every row is highlighted, the opening one's (left that morning) included, so the strip
    // draws one band over the whole day, naming the kind met: rain, not the wind none bring.
    for (const date of ["Mon, Dec 21", "Tue, Dec 22"]) {
      const day = dayOn(page, date);
      const rows = await dayRows(day).count();
      await expect(day.locator("[data-highlighted]")).toHaveCount(rows);
      await expect(day.locator("[data-mark]")).toHaveCount(1);
      await expect(day.locator("[data-mark]")).toHaveAttribute("data-mark", "rain");
    }
    await expect(dayOn(page, "Sun, Dec 20").locator("[data-mark]")).toHaveCount(0);

    // The graphs mark them too, the checkboxes staying above the tabs.
    await viewTab(page, trip.tabGraphs).click();
    const graph = page.getByRole("figure").filter({ hasText: trip.graph });
    await expect(graph.locator("[data-mark]").first()).toHaveAttribute("data-mark", "rain");
    const rain = highlightGroup(page).getByRole("checkbox", {
      name: trip.highlight.rain,
      exact: true,
    });
    await rain.uncheck();
    await expect(graph.locator("[data-mark]")).toHaveCount(0);
    await rain.check();
    const checkboxes = await highlightGroup(page).boundingBox();
    expect(checkboxes?.y ?? 0).toBeLessThan((await graph.boundingBox())?.y ?? 0);
    // The days' row fields sit on the Days tab, the same checkboxes above them.
    await viewTab(page, trip.tabDays).click();
    const rowFields = page.getByRole("button", { name: trip.rowFieldsButton });
    expect(checkboxes?.y ?? 0).toBeLessThan((await rowFields.boundingBox())?.y ?? 0);
    expect(await highlightGroup(page).boundingBox()).toEqual(checkboxes);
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
});

test("fits each day's strip in its card on a phone, keeping its place on a day the forecast doesn't reach", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T12%3A00&drive=8`);
  const day = daySections(page).first();
  const strip = day.locator('svg[preserveAspectRatio="none"]');
  // The day's summary, which opens the drawing folded away under it.
  const caption = day.getByRole("button", { name: /^-?\d+( to -?\d+)? °C, / });
  await expect(caption).toHaveAttribute("aria-expanded", "false");
  await expect(strip).toBeHidden();
  await caption.click();
  await expect(caption).toHaveAttribute("aria-expanded", "true");
  await expect(strip).toBeVisible();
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
  const text = caption.locator("span");
  await text.evaluate((each) => {
    each.textContent = "8 to 13 °C, 2.4 mm at City 148, snow at City 76; forecast until City 200";
  });
  const lines = await text.evaluate((each) => {
    const range = document.createRange();
    range.selectNodeContents(each);
    return { count: range.getClientRects().length, cut: each.scrollHeight > each.clientHeight };
  });
  expect(lines).toEqual({ count: 2, cut: false });
  expect((await firstRow.boundingBox())?.y).toBe(rowBefore?.y);

  await page.setViewportSize({ width: 1440, height: 900 });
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
  const [firstDayRow, secondDayRow] = await Promise.all(
    [first, second].map((day) => day.getByRole("listitem").first().boundingBox()),
  );
  expect(secondDayRow?.y).toBeCloseTo(firstDayRow?.y ?? 0, 0);
});

test("holds the strip's place while the forecast loads, its rain bars on the line's scale at a larger root font size", async ({
  page,
}) => {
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

  await page.evaluate(() => {
    document.documentElement.style.fontSize = "20px";
  });
  const summaries = stopsRegion(page).getByRole("button", { name: /^-?\d+( to -?\d+)? °C, / });
  for (const summary of await summaries.all()) await summary.click();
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
