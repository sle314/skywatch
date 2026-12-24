import { expect, type Page, test } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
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
