import type { Page } from "@playwright/test";
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import {
  choose,
  daySections,
  moon,
  nightLine,
  openSettings,
  pointNames,
  routeCards,
  sharedTrip,
  stops,
  stopsRegion,
  trip,
} from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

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

test.describe("sleeping elsewhere", () => {
  const sleepNear = (page: Page) =>
    page.getByRole("button", { name: /^Sleep somewhere off the route near / });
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

test("moves a town and the stops before it into the day before, its hours growing", async ({
  page,
}) => {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&drive=8`);
  await expect(daySections(page)).toHaveCount(4);
  // Day 2's second town after its opening night, past day 1's 8 h and a tenth.
  const move = daySections(page)
    .nth(1)
    .getByRole("listitem")
    .nth(2)
    .getByRole("button", { name: /^Move .+ and the stops before it into day 1$/ });
  const label = (await move.getAttribute("aria-label")) ?? "";
  const name = label.replace(/^Move (.+) and the stops before it into day 1$/, "$1");
  await move.click();
  await expect(page).toHaveURL(/night=/);
  await expect(nightLine(page, 0)).toHaveText(new RegExp(`^Night in ${name} · leaves `));
  const chosen = page.getByRole("button", { name: `Spend a night at ${name}`, exact: true });
  await expect(chosen).toHaveAttribute("aria-pressed", "true");
  await expect(chosen).toBeFocused();
  // Day 1's hours grew to reach it, so it isn't a long day, and day 2 on keep their 8 h.
  await expect(page).toHaveURL(/drive=(8\.5|9|9\.5|10|10\.5)%2C8(&|$)/);
  await expect(
    daySections(page)
      .first()
      .getByText(/^Long day: /),
  ).toHaveCount(0);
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
