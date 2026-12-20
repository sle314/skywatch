import { expect, type Locator, type Page, test } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { fakeOpenMeteo, lisbon, oslo } from "./open-meteo";

const lists = messages.lists;
const LISTS_KEY = "weather-saved-city-lists";

const trip = {
  id: "trip",
  name: "Trip",
  cities: [lisbon, { ...oslo, day: 2 }],
  start: "2026-12-21",
};
const home = { id: "home", name: "Home", cities: [oslo] };

/** Starts the page with these lists already saved in the browser, or `text` stored as them. */
async function withLists(page: Page, saved: object[] | string) {
  await page.addInitScript(
    ({ key, text }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, text);
    },
    { key: LISTS_KEY, text: typeof saved === "string" ? saved : JSON.stringify(saved) },
  );
}

// Pages visited before stay in the document, hidden, so only the shown one's nav counts.
const nav = (page: Page) =>
  page.getByRole("navigation", { name: messages.views.label }).filter({ visible: true });
const cards = (page: Page) => page.getByRole("list", { name: lists.cards }).getByRole("listitem");

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("not laid out");
  return found;
}

async function expectInside(inner: Locator, outer: Locator) {
  const a = await box(inner);
  const b = await box(outer);
  expect(a.x).toBeGreaterThanOrEqual(b.x - 0.5);
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width + 0.5);
}

/** The nav is one row, nothing in it cut off. */
async function expectOneRow(page: Page) {
  const links = nav(page).getByRole("link");
  await expect(links).toHaveCount(4);
  const tops = new Set<number>();
  for (const link of await links.all()) {
    tops.add(Math.round((await box(link)).y));
    await expectInside(link, nav(page));
  }
  expect(tops.size).toBe(1);
  expect(await nav(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
}

test("the nav reaches the saved lists from every view", async ({ page }) => {
  await fakeOpenMeteo(page);
  for (const path of ["/", "/city", "/route"]) {
    await page.goto(path);
    await nav(page).getByRole("link", { name: messages.views.lists }).click();
    await expect(page).toHaveURL(/\/lists$/);
    await expect(page.getByRole("heading", { name: lists.title, level: 1 })).toBeVisible();
    await expect(nav(page).getByRole("link", { name: messages.views.lists })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
});

test("shows each saved list, opens one in Compare cities and deletes one", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip, home]);
  await page.goto("/lists");
  await expect(cards(page)).toHaveCount(2);
  const first = cards(page).first();
  await expect(first.getByRole("heading", { name: "Trip" })).toBeVisible();
  await expect(first).toContainText("2 locations over 3 days · Lisbon → Oslo");
  await expect(first).toContainText("First day: Mon, Dec 21");
  await expect(cards(page).nth(1)).not.toContainText("First day");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete Home" }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByText("Deleted Home")).toBeVisible();

  await page.getByRole("button", { name: "Open Trip in Compare cities" }).click();
  await expect(page).toHaveURL(/\/\?date=2026-12-21$/);
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(
    rows.filter({ hasText: "Oslo" }).getByRole("heading", { name: /Day 3/ }),
  ).toBeVisible();

  // Coming back reads the lists again.
  await nav(page).getByRole("link", { name: messages.views.lists }).click();
  await expect(cards(page)).toHaveCount(1);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete Trip" }).click();
  await expect(page.getByText(lists.empty)).toBeVisible();
});

test("opens a list without days on Compare's own day", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [home]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Home in Compare cities" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("1 location on the same day")).toBeVisible();
});

test("says when the browser's lists can't be read", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, "{not json");
  await page.goto("/lists");
  await expect(page.getByText(messages.savedLists.unreadable)).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("puts the nav in two rows of two and the cards one above the other", async ({ page }) => {
    await fakeOpenMeteo(page);
    await withLists(page, [trip, home]);
    await page.goto("/lists");
    await expect(cards(page)).toHaveCount(2);
    const links = nav(page).getByRole("link");
    const a = await box(links.nth(0));
    const b = await box(links.nth(1));
    const c = await box(links.nth(2));
    const d = await box(links.nth(3));
    expect(Math.round(a.y)).toBe(Math.round(b.y));
    expect(Math.round(c.y)).toBe(Math.round(d.y));
    expect(c.y).toBeGreaterThan(a.y);
    const [first, second] = await Promise.all([box(cards(page).first()), box(cards(page).nth(1))]);
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
  });
});

for (const width of [640, 768, 1024]) {
  test(`keeps the nav in one row at ${width} px`, async ({ page }) => {
    await fakeOpenMeteo(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/lists");
    await expectOneRow(page);
    // Compare cities puts the nav beside the cities from 768 px.
    await page.goto("/");
    await expectOneRow(page);
  });
}

for (const [width, beside] of [
  [1024, false],
  [1280, true],
] as const) {
  test(`keeps Compare's Days slider whole at ${width} px`, async ({ page }) => {
    await fakeOpenMeteo(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const slider = page.getByRole("slider").filter({ visible: true });
    const bar = nav(page).locator("xpath=../..");
    await expectInside(slider, bar);
    const [navBox, sliderBox] = await Promise.all([box(nav(page)), box(slider)]);
    if (beside) expect(sliderBox.y).toBeLessThan(navBox.y + navBox.height);
    else expect(sliderBox.y).toBeGreaterThanOrEqual(navBox.y + navBox.height);
  });
}
