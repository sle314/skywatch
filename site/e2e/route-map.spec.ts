import type { Locator, Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import { fakeRouteApi, TILE_HOST } from "./routes-api";

const trip = messages.trip;
const sharedTrip =
  "/?from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333";
/** The routes fixture's count of routes between Zagreb and Lisbon. */
const ROUTES_FOUND = 2;

const mapButton = (page: Page) => page.getByRole("button", { name: trip.mapButton, exact: true });
const mapRegion = (page: Page) => page.getByRole("region", { name: trip.mapRegion });
const mapCanvas = (page: Page) => page.getByRole("group", { name: trip.mapKeys });

/** Counts the tile requests the page makes, and every URL they went to. */
function watchTiles(page: Page) {
  const urls: string[] = [];
  page.on("request", (request) => {
    if (TILE_HOST.test(request.url())) urls.push(request.url());
  });
  return urls;
}

/** Opens the map on the shared trip, once its routes are found. */
async function openMap(page: Page, query = "") {
  await page.goto(`${sharedTrip}${query}`);
  await mapButton(page).click();
  await expect(mapCanvas(page)).toBeVisible();
}

/** The element the page scrolls in, the nearest ancestor of the map that scrolls. */
const scrollerOf = (page: Page) =>
  mapRegion(page).evaluateHandle((region) => {
    let element: HTMLElement | null = region.parentElement;
    while (element && getComputedStyle(element).overflowY !== "auto") {
      element = element.parentElement;
    }
    return element;
  });

type Point = { x: number; y: number };
const centre = (box: { x: number; y: number; width: number; height: number } | null): Point => ({
  x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
  y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
});

/** The point nearest `near` on the bare map, clear of pins and controls, so a press there
 * reaches the map itself. */
const barePoint = (page: Page, near: Point) =>
  mapCanvas(page).evaluate((map, near) => {
    const box = map.getBoundingClientRect();
    for (let ring = 0; ring < 40; ring++) {
      const steps = Math.max(1, ring * 8);
      for (let step = 0; step < steps; step++) {
        const angle = (2 * Math.PI * step) / steps;
        const x = near.x + ring * 6 * Math.cos(angle);
        const y = near.y + ring * 6 * Math.sin(angle);
        if (x < box.left + 4 || x > box.right - 4 || y < box.top + 4 || y > box.bottom - 4) {
          continue;
        }
        const hit = document.elementFromPoint(x, y);
        if (hit && map.contains(hit) && !hit.closest("button, a, .leaflet-control")) {
          return { x, y };
        }
      }
    }
    throw new Error("no bare point on the map");
  }, near);

/** Asks for reduced motion, before the map opens: no zoom animation and no glide after a drag.
 * The pinned clock would otherwise make a drag's speed 0 px over 0 ms. */
const reduceMotion = (page: Page) => page.emulateMedia({ reducedMotion: "reduce" });

/** The chosen route's line, where it sits inside the map's box. */
async function lineInMap(page: Page) {
  const map = await mapCanvas(page).boundingBox();
  const line = await mapRegion(page).locator(".leaflet-overlay-pane path").last().boundingBox();
  return {
    x: (line?.x ?? 0) - (map?.x ?? 0),
    y: (line?.y ?? 0) - (map?.y ?? 0),
    width: line?.width ?? 0,
  };
}

/** Every row of every day, a night's stop counted again as the next day's first. */
const stopRows = (page: Page) =>
  page
    .getByRole("region", { name: trip.stops })
    .getByRole("list", { name: /^(Along the way|Day \d+ stops)$/ })
    .getByRole("listitem");

/** Every pin, shown or hidden while zoomed out. */
const allPins = (page: Page) => mapRegion(page).locator("[data-pin]");
/** The pins shown, as buttons. */
const shownPins = (page: Page) => mapCanvas(page).getByRole("button", { name: /^Forecast for / });
/** A stop's pin, shown or not, by its place; found by CSS, as a modal dialog hides the map's
 * region from role queries. */
const pinOf = (page: Page, place: string) =>
  page
    .locator("#route-map")
    .locator(
      `[data-pin][aria-label^="Forecast for ${place},"], [data-pin][aria-label="Forecast for ${place}"]`,
    );
/** The Leaflet marker holding a pin, which keeps its box while the pin is hidden. */
const markerOf = (pin: Locator) => pin.locator("xpath=..");
const townDialog = (page: Page, name: string) => page.getByRole("dialog", { name });
/** Closed in the page, the dialog takes its history entry back a moment later. */
const entryGone = (page: Page) =>
  expect.poll(() => page.evaluate(() => window.history.state?.townDialog)).toBeUndefined();

/** Leaflet animates a zoom, ignoring drags meanwhile; it ends on a timer, which the pinned clock
 * leaves running. */
async function zoomEnded(page: Page) {
  const pane = mapRegion(page).locator(".leaflet-map-pane");
  // A zoom starts on the next frame: wait one before trusting the class.
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(pane).not.toHaveClass(/leaflet-zoom-anim/);
}

/** Zooms in around a bare point beside a stop until its pin shows, never double-clicking a pin,
 * whose two clicks would open its forecast. */
async function zoomInOn(page: Page, place: string, { past = 0 } = {}) {
  const pin = pinOf(page, place);
  let extra = past;
  for (let tries = 0; tries < 10; tries++) {
    if ((await pin.isVisible()) && extra-- <= 0) return;
    const point = await barePoint(page, centre(await markerOf(pin).boundingBox()));
    await page.mouse.dblclick(point.x, point.y);
    await zoomEnded(page);
  }
  throw new Error(`${place}'s pin never showed`);
}

/** Drags the map with the mouse from a bare point by `by`, opened with `reduceMotion`, so it
 * stops where the pointer lets go; the arrow keys' pans are animated by the clock, which the
 * tests pin. */
async function dragMap(page: Page, from: Point, by: Point) {
  const start = await barePoint(page, from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + by.x, start.y + by.y, { steps: 12 });
  await page.mouse.up();
}

/** A point of `pin` the pointer reaches, as a neighbour may cover part of it. */
const reachablePoint = (pin: Locator) =>
  pin.evaluate((button) => {
    const box = button.getBoundingClientRect();
    for (const [dx, dy] of [
      [0.5, 0.5],
      [0.3, 0.3],
      [0.7, 0.3],
      [0.3, 0.7],
      [0.7, 0.7],
    ] as const) {
      const x = box.left + box.width * dx;
      const y = box.top + box.height * dy;
      if (button.contains(document.elementFromPoint(x, y))) return { x, y };
    }
    throw new Error("the pin is covered");
  });

test.describe("the route's map", () => {
  test("shows the route on a map", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    const tiles = watchTiles(page);
    await page.goto(sharedTrip);
    await expect(mapButton(page)).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("list", { name: trip.routes, exact: true })).toBeVisible();
    expect(tiles).toEqual([]);

    await mapButton(page).click();
    await expect(mapButton(page)).toHaveAttribute("aria-expanded", "true");
    await expect(mapRegion(page)).toBeVisible();
    await expect.poll(() => tiles.length).toBeGreaterThan(0);
    for (const url of tiles) expect(url).toMatch(/^https:\/\/tile\.openstreetmap\.org\//);
    const attribution = mapRegion(page).getByRole("link", { name: "OpenStreetMap" });
    await expect(attribution).toBeVisible();
    await expect(attribution).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    // Only OpenStreetMap's credit, in the page's own words.
    await expect(mapRegion(page).locator(".leaflet-control-attribution a")).toHaveCount(1);
    // The tiles show at once, without a fade the pinned clock would hold at nothing.
    const tile = mapRegion(page).locator(".leaflet-tile-loaded").first();
    await expect(tile).toBeVisible();
    expect(await tile.evaluate((image) => getComputedStyle(image).opacity)).toBe("1");
    // The chosen route and its casing, and one line per alternative.
    await expect(mapRegion(page).locator(".leaflet-overlay-pane path")).toHaveCount(
      2 + (ROUTES_FOUND - 1),
    );
    // Zooms are animated, when motion isn't reduced.
    await expect(mapRegion(page).locator(".leaflet-proxy")).toHaveCount(1);
    await expect(page.locator("#route-map-end")).not.toContainText(trip.mapForecastFailed);
    // The tiles' note, empty, yet ready to be announced.
    await expect(mapRegion(page).getByRole("status")).toHaveText("");

    await mapButton(page).click();
    await expect(mapRegion(page)).toHaveCount(0);
  });

  test("says when the map's tiles can't load", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.route(TILE_HOST, (route) => route.abort());
    await openMap(page);
    await expect(mapRegion(page).getByRole("status")).toHaveText(trip.mapTilesFailed);
    await expect(mapRegion(page).locator(".leaflet-overlay-pane path")).toHaveCount(3);
  });

  test("says when the tiles stop loading after the map showed", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    const note = mapRegion(page).getByRole("status");
    await expect(mapRegion(page).locator(".leaflet-tile-loaded").first()).toBeVisible();
    await expect(note).toHaveText("");
    await page.route(TILE_HOST, (route) => route.abort());
    await mapCanvas(page).focus();
    await page.keyboard.press("NumpadAdd");
    await expect(note).toHaveText(trip.mapTilesFailed);
  });

  test("says on the map when the forecast failed", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.route("https://*.open-meteo.com/v1/forecast**", (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    await openMap(page, "&depart=2026-12-20T12%3A00");
    await expect(page.locator("#route-map-end")).toContainText(trip.mapForecastFailed);
  });

  test("keeps the map's view on coming back from another page", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await reduceMotion(page);
    await openMap(page);
    const fitted = await lineInMap(page);
    await mapCanvas(page).focus();
    await page.keyboard.press("NumpadAdd");
    const zoomed = await lineInMap(page);
    expect(zoomed.width / fitted.width).toBeCloseTo(2, 1);
    await page.getByRole("link", { name: messages.views.compare }).click();
    await expect(mapCanvas(page)).toBeHidden();
    await page.getByRole("link", { name: messages.views.route }).click();
    await expect(mapCanvas(page)).toBeVisible();
    // Where it was, to the pixel: refitted, it would be half as wide.
    await expect
      .poll(async () => {
        const back = await lineInMap(page);
        return Math.max(
          ...(["x", "y", "width"] as const).map((key) => Math.abs(back[key] - zoomed[key])),
        );
      })
      .toBeLessThan(1);
  });

  test("holds the map still when reduced motion is asked for", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await reduceMotion(page);
    await openMap(page);
    await expect(mapRegion(page).locator(".leaflet-proxy")).toHaveCount(0);
    const fitted = await lineInMap(page);
    await mapCanvas(page).focus();
    await page.keyboard.press("NumpadAdd");
    // Zoomed at once, never through an animation.
    expect((await lineInMap(page)).width / fitted.width).toBeCloseTo(2, 1);
  });

  test("takes the pins away while another route's stops load", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    await expect(allPins(page)).toHaveCount(await stopRows(page).count());
    let listTowns = () => {};
    const listed = new Promise<void>((resolve) => {
      listTowns = resolve;
    });
    await page.route("**/api/towns", async (route) => {
      await listed;
      await route.fallback();
    });
    await page
      .getByRole("list", { name: trip.routes, exact: true })
      .getByRole("button")
      .nth(1)
      .click();
    await expect(allPins(page)).toHaveCount(0);
    await expect(mapRegion(page).locator(".leaflet-marker-icon")).toHaveCount(0);
    listTowns();
    await expect(stopRows(page).first()).toBeVisible();
    await expect(allPins(page)).toHaveCount(await stopRows(page).count());
  });

  test("says the map couldn't load where it said it was loading", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await page.goto(sharedTrip);
    await expect(mapButton(page)).toBeVisible();
    let fail = () => {};
    const failing = new Promise<void>((resolve) => {
      fail = resolve;
    });
    // The page has loaded: the map's own code is all that is asked for now.
    await page.route("**/_next/static/**", async (route) => {
      await failing;
      await route.abort();
    });
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning") warnings.push(message.text());
    });
    await mapButton(page).click();
    const status = mapRegion(page).getByRole("status");
    await expect(status).toHaveText(trip.mapLoading);
    const loading = await status.elementHandle();
    fail();
    await expect(status).toHaveText(trip.mapFailed);
    // The same live region, so the change is announced.
    expect(await loading?.evaluate((element) => element.isConnected)).toBe(true);
    expect(warnings.some((text) => text.startsWith("route_map_load_failed"))).toBe(true);
  });

  test("puts focus on Map or the routes when the map goes with the routes", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    await mapCanvas(page).focus();
    // Another trip's routes, held on their way, take the map with the old ones.
    await page.route("**/api/routes", () => {});
    await page.evaluate(() =>
      window.history.pushState(
        null,
        "",
        "/?from=Lisbon%2CPortugal%2C38.71667%2C-9.13333&to=Zagreb%2CCroatia%2C45.81444%2C15.97798",
      ),
    );
    await expect(mapRegion(page)).toHaveCount(0);
    await expect(mapButton(page)).toHaveCount(0);
    await expect(page.getByRole("region", { name: trip.routes })).toBeFocused();
  });

  test("keeps the map under a dialog", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    await mapCanvas(page).evaluate((map) => map.scrollIntoView({ block: "center" }));
    expect(await mapCanvas(page).evaluate((map) => getComputedStyle(map).isolation)).toBe(
      "isolate",
    );
    const zoom = await mapRegion(page).locator(".leaflet-control-zoom").boundingBox();
    expect(zoom).not.toBeNull();
    await page.getByRole("button", { name: trip.saveList }).click();
    await expect(page.getByRole("dialog", { name: trip.saveListTitle })).toBeVisible();
    const onTop = await page.evaluate(
      ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest(".leaflet-control-zoom")),
      { x: (zoom?.x ?? 0) + (zoom?.width ?? 0) / 2, y: (zoom?.y ?? 0) + (zoom?.height ?? 0) / 2 },
    );
    expect(onTop).toBe(false);
  });

  test("skips the map", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    const entries = await page.evaluate(() => window.history.length);
    const skip = page.getByRole("link", { name: trip.mapSkip });
    await skip.focus();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("#route-map-end")).toBeFocused();
    expect(new URL(page.url()).hash).toBe("");
    expect(await page.evaluate(() => window.history.length)).toBe(entries);
  });

  test("fits a phone, and a click on it doesn't scroll the page", async ({ page }) => {
    // A short phone, so the map can sit half off the screen's bottom with the page scrolled to it.
    const screen = { width: 390, height: 640 };
    await page.setViewportSize(screen);
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    const box = await mapCanvas(page).boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= screen.width).toBe(true);
    const scroller = await scrollerOf(page);
    // The page scrolls past the map, in its own container rather than the window.
    const before = await scroller.evaluate((element) => element?.scrollTop ?? 0);
    await scroller.evaluate((element) => element?.scrollBy(0, 2000));
    expect(await scroller.evaluate((element) => element?.scrollTop ?? 0)).toBeGreaterThan(before);

    // The map half off the bottom of the screen.
    await mapCanvas(page).evaluate((map) => map.scrollIntoView({ block: "start" }));
    const top = (await mapCanvas(page).boundingBox())?.y ?? 0;
    const height = box?.height ?? 0;
    await scroller.evaluate(
      (element, by) => element?.scrollBy(0, by),
      top - (screen.height - height / 2),
    );
    const half = await mapCanvas(page).boundingBox();
    expect(half && half.y < screen.height && half.y + half.height > screen.height).toBe(true);
    const scrolled = await scroller.evaluate((element) => element?.scrollTop ?? 0);
    // A click where the map shows, never `locator.click`, which scrolls its target into view.
    await page.mouse.click((half?.x ?? 0) + 40, ((half?.y ?? 0) + screen.height) / 2);
    await expect(mapCanvas(page)).toBeFocused();
    expect(await scroller.evaluate((element) => element?.scrollTop ?? 0)).toBe(scrolled);
  });

  test("darkens the tiles in the dark theme only", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    const filter = () =>
      mapRegion(page)
        .locator(".leaflet-tile-pane")
        .evaluate((pane) => getComputedStyle(pane).filter);
    const themeButton = page.getByRole("button", { name: /Change theme/ });
    await themeButton.click(); // system → light
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    expect(await filter()).toBe("none");
    await themeButton.click(); // light → dark
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await filter()).not.toBe("none");
  });

  test("marks each stop on the map", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    await expect(allPins(page)).toHaveCount(await stopRows(page).count());
    // Zoomed out, only the ends show; the towns would pile up.
    await expect(shownPins(page)).toHaveCount(2);
    await expect(shownPins(page).first()).toHaveAccessibleName(/^Forecast for Zagreb, /);
    await expect(pinOf(page, "Zagreb")).toHaveAccessibleName(/, Clear, /);
    await zoomInOn(page, "City 4");
    expect(await shownPins(page).count()).toBeGreaterThan(2);
  });

  test("marks the nights and a later day's weather", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page, "&drive=8");
    const nights = allPins(page).and(mapRegion(page).locator("[data-night]"));
    await expect(nights).toHaveCount(3);
    // The nights show however far out the map is.
    for (const night of await nights.all()) await expect(night).toBeVisible();
    await expect(
      mapRegion(page).getByRole("button", { name: /, Moderate rain, / }),
    ).not.toHaveCount(0);
  });

  test("opens a stop's forecast from the map", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await reduceMotion(page);
    await openMap(page);
    await zoomInOn(page, "City 4");
    const pin = pinOf(page, "City 4");
    const at = await reachablePoint(pin);
    await page.mouse.click(at.x, at.y);
    const dialog = townDialog(page, "City 4");
    await expect(dialog).toHaveAccessibleDescription(/You get here /);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(pin).toBeFocused();
    await entryGone(page);
    for (const key of ["Enter", "Space"]) {
      await pin.focus();
      await page.keyboard.press(key);
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(pin).toBeFocused();
      await entryGone(page);
    }

    // Near the map's edge, a click opens the forecast without moving the map under it.
    const map = await mapCanvas(page).boundingBox();
    const box = await pin.boundingBox();
    await dragMap(page, centre(map), {
      x: (map?.x ?? 0) + 20 - (box?.x ?? 0),
      y: 0,
    });
    const near = await pin.boundingBox();
    expect(near && map && near.x - map.x).toBeLessThan(40);
    const edge = await reachablePoint(pin);
    await page.mouse.click(edge.x, edge.y);
    await expect(dialog).toBeVisible();
    expect(await pin.boundingBox()).toEqual(near);
  });

  test("moves through the map from the keyboard", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    await page.getByRole("link", { name: trip.mapSkip }).focus();
    await page.keyboard.press("Tab");
    await expect(mapCanvas(page)).toBeFocused();
    const shown = await shownPins(page).count();
    const names = await shownPins(page).evaluateAll((pins) =>
      pins.map((pin) => pin.getAttribute("aria-label")),
    );
    for (const name of names) {
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus")).toHaveAttribute("aria-label", name ?? "");
    }
    expect(names[0]).toMatch(/^Forecast for Zagreb, /);
    expect(shown).toBe(names.length);
    // Past the last pin: the zoom buttons, the attribution, then out of the map.
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveAttribute("title", trip.mapZoomIn);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const inPins = await page.evaluate(() =>
      Boolean(document.activeElement?.closest("[data-pin]")),
    );
    expect(inPins).toBe(false);
  });

  test("brings a pin reached by Tab into view without scrolling the page", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await reduceMotion(page);
    await openMap(page);
    await zoomInOn(page, "City 4", { past: 2 });
    // The second pin near the map's right edge, so Zagreb, east of it, lies past that edge,
    // where the browser could scroll the map's container to show it.
    const map = await mapCanvas(page).boundingBox();
    const second = shownPins(page).nth(1);
    const box = await second.boundingBox();
    await dragMap(page, centre(map), {
      x: (map?.x ?? 0) + (map?.width ?? 0) - 60 - (box?.x ?? 0),
      y: 0,
    });
    const zagreb = pinOf(page, "Zagreb");
    const outside = await markerOf(zagreb).boundingBox();
    expect(outside && map && outside.x > map.x + map.width).toBe(true);
    await page.getByRole("link", { name: trip.mapSkip }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(second).toBeFocused();
    const scroller = await scrollerOf(page);
    const pageScroll = await scroller.evaluate((element) => element?.scrollTop);
    await page.keyboard.press("Shift+Tab");
    await expect(zagreb).toBeFocused();
    expect(await scroller.evaluate((element) => element?.scrollTop)).toBe(pageScroll);
    expect(
      await mapCanvas(page).evaluate((element) => [element.scrollTop, element.scrollLeft]),
    ).toEqual([0, 0]);
    const inView = await zagreb.boundingBox();
    expect(inView && map && inView.x >= map.x && inView.x + inView.width <= map.x + map.width).toBe(
      true,
    );
  });

  test("zooms from the keyboard and the wheel while a pin has focus", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    const apart = async () => {
      const from = centre(await markerOf(pinOf(page, "Zagreb")).boundingBox());
      const to = centre(await markerOf(pinOf(page, "Lisbon")).boundingBox());
      return Math.hypot(from.x - to.x, from.y - to.y);
    };
    await page.getByRole("link", { name: trip.mapSkip }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const zagreb = pinOf(page, "Zagreb");
    await expect(zagreb).toBeFocused();
    const fitted = await apart();
    await page.keyboard.press("NumpadAdd");
    await zoomEnded(page);
    expect((await apart()) / fitted).toBeCloseTo(2, 1);

    const zoomed = await apart();
    const map = await mapCanvas(page).boundingBox();
    const point = await barePoint(page, centre(map));
    await page.mouse.move(point.x, point.y);
    await page.mouse.wheel(0, -120);
    await expect.poll(apart).toBeGreaterThan(zoomed * 1.5);
    await expect(zagreb).toBeFocused();
  });

  test("rings the stops in the weather ticked, with a legend", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    // Leaving Sun 12:00 at 8 h a day: the stops reached from Monday are in the fixture's rain.
    await openMap(page, "&depart=2026-12-20T12%3A00&drive=8");
    const watched = mapRegion(page).locator("[data-pin][data-watch]");
    const legend = page.locator("#route-map-end");
    await expect(watched).toHaveCount(0);
    await expect(legend).toContainText(trip.mapLegend.weather);
    await expect(legend).not.toContainText("Watch for:");

    const rain = page.getByRole("checkbox", { name: trip.highlight.rain, exact: true });
    await rain.check();
    const highlightedRows = page
      .getByRole("region", { name: trip.stops })
      .locator("[data-highlighted]");
    await expect(highlightedRows).not.toHaveCount(0);
    // A night's stop opens the next day again, so its rows count once, by their town.
    const towns = await highlightedRows.evaluateAll(
      (rows) =>
        new Set(
          rows.map((row) =>
            row.querySelector('button[aria-label^="Forecast for "]')?.getAttribute("aria-label"),
          ),
        ).size,
    );
    await expect(watched).toHaveCount(towns);
    // Zoomed out, some of them show, standing apart rather than in a pile.
    const shownWatched = await watched.evaluateAll((pins) =>
      pins
        .map((pin) => pin.getBoundingClientRect())
        .filter((box) => box.width > 0)
        .map(({ x, y, width }) => ({ x, y, width })),
    );
    expect(shownWatched.length).toBeGreaterThan(0);
    expect(shownWatched.length).toBeLessThan(towns);
    for (const [index, box] of shownWatched.entries()) {
      for (const other of shownWatched.slice(index + 1)) {
        expect(Math.hypot(box.x - other.x, box.y - other.y)).toBeGreaterThanOrEqual(box.width - 1);
      }
    }
    await expect(legend).toContainText(trip.mapLegend.watch.replace("{kinds}", "rain"));

    await rain.uncheck();
    await expect(watched).toHaveCount(0);
    await expect(legend).not.toContainText("Watch for:");
  });

  test("keeps a focused pin shown as the map zooms out", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await openMap(page);
    await zoomInOn(page, "City 4");
    const pin = pinOf(page, "City 4");
    await pin.focus();
    for (let step = 0; step < 3; step++) {
      await page.keyboard.press("NumpadSubtract");
      await zoomEnded(page);
    }
    await expect(pin).toBeVisible();
    await expect(pin).toBeFocused();
    // Its forecast hands the focus back to it on closing.
    await page.keyboard.press("Enter");
    await expect(townDialog(page, "City 4")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(pin).toBeFocused();
    await entryGone(page);
    // Once the focus moves on, it hides with its neighbours.
    await page.keyboard.press("Tab");
    await expect(pin).toBeHidden();
  });

  test("lets a kept pin hide once the page's background is pressed", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    await zoomInOn(page, "City 4");
    const pin = pinOf(page, "City 4");
    await pin.focus();
    for (let step = 0; step < 3; step++) {
      await page.keyboard.press("NumpadSubtract");
      await zoomEnded(page);
    }
    await expect(pin).toBeVisible();
    await page.getByRole("heading", { name: trip.title, level: 1 }).click();
    await expect(pin).toBeHidden();
  });

  test("opens the forecast of a pin shown only because it has focus", async ({ page }) => {
    await fakeOpenMeteo(page, { anyForecast: "forecast-lisbon" });
    await fakeRouteApi(page);
    await openMap(page);
    await zoomInOn(page, "City 4");
    const pin = pinOf(page, "City 4");
    await pin.focus();
    for (let step = 0; step < 3; step++) {
      await page.keyboard.press("NumpadSubtract");
      await zoomEnded(page);
    }
    await pin.click();
    await expect(townDialog(page, "City 4")).toBeVisible();
  });

  test("leaves the page's keys alone once a focused pin goes with its stop", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await openMap(page);
    await page.getByRole("link", { name: trip.mapSkip }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(pinOf(page, "Zagreb")).toBeFocused();
    // New stops from the address, the focus still on the pin, as Back to another spacing does.
    // Chromium fires focusout as the pin goes; Firefox and Safari fire nothing, as here.
    await page.evaluate(() => {
      const swallow = (event: Event) => event.stopImmediatePropagation();
      for (const type of ["focusout", "blur"]) window.addEventListener(type, swallow, true);
      const address = new URL(location.href);
      address.searchParams.set("spacing", "200");
      history.replaceState(null, "", address);
      return new Promise<void>((resolve) => {
        const stopped = () => {
          if (document.activeElement !== document.body) return requestAnimationFrame(stopped);
          for (const type of ["focusout", "blur"]) window.removeEventListener(type, swallow, true);
          resolve();
        };
        stopped();
      });
    });
    await page.getByRole("button", { name: trip.editTrip }).click();
    const via = page.getByRole("searchbox", { name: trip.viaSearch });
    await via.click();
    await page.keyboard.type("6-");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.type("x");
    await expect(via).toHaveValue("6x-");
  });
});

test.describe("the route's map on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 640 } });

  /** Moves one finger across the screen from `from` by `by`, as the browser's own touch input,
   * which scrolls the page as a real swipe does. */
  async function swipe(page: Page, from: Point, by: Point) {
    const cdp = await page.context().newCDPSession(page);
    const at = (step: number) => [
      { x: from.x + (by.x * step) / 10, y: from.y + (by.y * step) / 10 },
    ];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let step = 1; step <= 10; step++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(step) });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  }

  /** Waits until `read` gives the same value two frames running, as a fling's scroll ends. */
  async function settled(read: () => Promise<number>) {
    let last = Number.NaN;
    await expect
      .poll(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        const now = await read();
        const same = now === last;
        last = now;
        return same;
      })
      .toBe(true);
  }

  test("scrolls the page under a finger until the map is tapped", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await reduceMotion(page);
    await openMap(page);
    await mapCanvas(page).evaluate((map) => map.scrollIntoView({ block: "center" }));
    const scroller = await scrollerOf(page);
    const scrollTop = () => scroller.evaluate((element) => element?.scrollTop ?? 0);
    const before = await scrollTop();
    const lineBefore = await lineInMap(page);
    const start = await barePoint(page, centre(await mapCanvas(page).boundingBox()));
    await swipe(page, start, { x: 0, y: -120 });
    await expect.poll(scrollTop).toBeGreaterThan(before);
    await settled(scrollTop);
    expect(await lineInMap(page)).toEqual(lineBefore);
    await expect(mapCanvas(page)).not.toBeFocused();

    // Tapped, the map takes the finger: it moves, and the page stays.
    const tap = await barePoint(page, centre(await mapCanvas(page).boundingBox()));
    await page.touchscreen.tap(tap.x, tap.y);
    await expect(mapCanvas(page)).toBeFocused();
    const scrolled = await scrollTop();
    const lineFocused = await lineInMap(page);
    const from = await barePoint(page, centre(await mapCanvas(page).boundingBox()));
    await swipe(page, from, { x: 0, y: -80 });
    await expect.poll(async () => (await lineInMap(page)).y).toBeLessThan(lineFocused.y - 40);
    expect(await scrollTop()).toBe(scrolled);
  });

  test("still moves under a mouse at the first press", async ({ page }) => {
    await fakeOpenMeteo(page);
    await fakeRouteApi(page);
    await reduceMotion(page);
    await openMap(page);
    await mapCanvas(page).evaluate((map) => map.scrollIntoView({ block: "center" }));
    await expect(mapCanvas(page)).not.toBeFocused();
    const before = await lineInMap(page);
    const start = await barePoint(page, centre(await mapCanvas(page).boundingBox()));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x - 60, start.y, { steps: 12 });
    await page.mouse.up();
    await expect(mapCanvas(page)).toBeFocused();
    expect((await lineInMap(page)).x).toBeLessThan(before.x - 40);
  });
});
