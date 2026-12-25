import type { Locator, Page } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { placesStamp } from "../src/cities/working-trip";
import { expect, test } from "./csp";
import { expectFitsCards, useLargeFont } from "./large-font";
import { fakeOpenMeteo, lisbon, oslo } from "./open-meteo";
import { stubPicker } from "./pickers";
import { fakeRouteApi } from "./routes-api";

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

/** The card's buttons fit inside it: Edit and Delete beside its name, its two ways to open the
 * list side by side below, well apart from them. */
async function expectCardButtons(card: Locator, listName: string) {
  const buttons = card.getByRole("button");
  await expect(buttons).toHaveCount(4);
  for (const button of await buttons.all()) await expectInside(button, card);
  const [name, edit, remove, compare, route] = await Promise.all([
    box(card.getByRole("heading", { name: listName })),
    box(card.getByRole("button", { name: `Edit ${listName}` })),
    box(card.getByRole("button", { name: `Delete ${listName}` })),
    box(card.getByRole("button", { name: `Open ${listName} in Compare cities` })),
    box(card.getByRole("button", { name: `Open ${listName} as a route` })),
  ]);
  expect(edit.x).toBeGreaterThan(name.x + name.width);
  expect(Math.round(remove.y)).toBe(Math.round(edit.y));
  expect(compare.y - (edit.y + edit.height)).toBeGreaterThanOrEqual(8);
  expect(Math.round(route.y)).toBe(Math.round(compare.y));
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
  for (const path of ["/compare", "/city", "/"]) {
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
  await expect(page).toHaveURL(/\/compare\?date=2026-12-21$/);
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

test("fits each list's card on a 360 px phone set to a large font", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await withLists(page, [trip, home]);
  await page.goto("/lists");
  await useLargeFont(page);
  await expectFitsCards(page, cards(page));
});

test("opens a list without days on Compare's own day", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [home]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Home in Compare cities" }).click();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(page.getByText("1 location on the same day")).toBeVisible();
});

test("opens a round trip as a route turning back at its farthest place", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  const loop = { id: "loop", name: "Loop", cities: [oslo, lisbon, { ...oslo, id: "o2", day: 1 }] };
  const stay = { id: "stay", name: "Stay", cities: [oslo, { ...oslo, id: "o2", day: 1 }] };
  await withLists(page, [loop, stay]);
  await page.goto("/lists");
  await expect(cards(page)).toHaveCount(2);
  // Nowhere to go but back where it started: no route.
  await expect(page.getByRole("button", { name: "Open Stay as a route" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open Loop as a route" }).click();
  await expect(page).toHaveURL(/\/\?from=Oslo/);
  const address = new URL(page.url()).searchParams;
  expect(address.get("via")).toMatch(/^Lisbon,/);
  expect(address.get("to")).toMatch(/^Oslo,/);
  // Lisbon ends the first day as the place it turns back at.
  expect(address.getAll("night").map((night) => night.split(",")[0])).toEqual(["Lisbon"]);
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
    // The card's buttons fit inside it: Edit and Delete beside its name, its two ways to open
    // the list side by side below.
    await expectCardButtons(cards(page).first(), "Trip");
  });
});

test("keeps a long name clear of its card's buttons on a wide screen", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const name = "Summer road trip from Lisbon to Oslo with the long way round through the Alps";
  await withLists(page, [{ ...trip, name }, home]);
  await page.goto("/lists");
  await expectCardButtons(cards(page).first(), name);
});

test("keeps the nav in one row from 640 px, and Compare's Days slider whole", async ({ page }) => {
  await fakeOpenMeteo(page);
  for (const width of [640, 768, 1024]) {
    await test.step(`at ${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/lists");
      await expectOneRow(page);
      // Compare cities puts the nav beside the cities from 768 px.
      await page.goto("/compare");
      await expectOneRow(page);
    });
  }

  for (const [width, beside] of [
    [1024, false],
    [1280, true],
  ] as const) {
    await test.step(`at ${width} px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/compare");
      const slider = page.getByRole("slider").filter({ visible: true });
      const bar = nav(page).locator("xpath=../..");
      await expectInside(slider, bar);
      const [navBox, sliderBox] = await Promise.all([box(nav(page)), box(slider)]);
      if (beside) expect(sliderBox.y).toBeLessThan(navBox.y + navBox.height);
      else expect(sliderBox.y).toBeGreaterThanOrEqual(navBox.y + navBox.height);
    });
  }
});

const editor = (page: Page) => page.getByRole("form", { name: /^Edit / });
const nameField = (page: Page) => editor(page).getByLabel(lists.name);

test("opens the first day's calendar on a click anywhere in its field", async ({ page }) => {
  const pickersAsked = await stubPicker(page);
  await fakeOpenMeteo(page);
  await withLists(page, [trip, home]);
  await page.goto("/lists?edit=trip");
  await editor(page).getByLabel(lists.startField).click();
  await expect.poll(pickersAsked).toBe(1);
});

test("renames a list and sets its first day", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip, home]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Edit Trip" }).click();
  await expect(page).toHaveURL(/\/lists\?edit=trip$/);
  const save = editor(page).getByRole("button", { name: lists.saveChanges });
  await expect(save).toBeDisabled();
  await nameField(page).fill("Holiday");
  await editor(page).getByLabel(lists.startField).fill("2026-12-24");
  await save.click();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(page.getByText("Updated Holiday")).toBeVisible();
  const first = cards(page).first();
  await expect(first.getByRole("heading", { name: "Holiday" })).toBeVisible();
  await expect(first).toContainText("First day: Thu, Dec 24");
  await expect(first).not.toContainText(lists.unsavedChanges);

  // A name another list has is refused, and says why.
  await page.getByRole("button", { name: "Edit Holiday" }).click();
  await nameField(page).fill("home");
  await editor(page).getByRole("button", { name: lists.saveChanges }).click();
  await expect(page.getByText(messages.savedLists.duplicate)).toBeVisible();
  await expect(page).toHaveURL(/\?edit=trip$/);
});

test("asks before Cancel drops changes", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip]);
  await page.goto("/lists?edit=trip");
  await nameField(page).fill("Holiday");
  page.once("dialog", (dialog) => dialog.dismiss());
  await editor(page).getByRole("button", { name: lists.cancel }).click();
  await expect(nameField(page)).toHaveValue("Holiday");
  page.once("dialog", (dialog) => dialog.accept());
  await editor(page).getByRole("button", { name: lists.cancel }).click();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(cards(page).first().getByRole("heading", { name: "Trip" })).toBeVisible();
  await expect(cards(page).first()).not.toContainText(lists.unsavedChanges);
});

/** Stores `saved` as the lists, as another tab saving them would. */
async function storeLists(page: Page, saved: object[]) {
  await page.evaluate(({ key, text }) => localStorage.setItem(key, text), {
    key: LISTS_KEY,
    text: JSON.stringify(saved),
  });
}

const storedLists = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), LISTS_KEY);

test("never saves over a list changed or deleted in another tab unseen", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip, home]);
  await page.goto("/lists?edit=trip");
  await nameField(page).fill("Holiday");
  const saveChanges = editor(page).getByRole("button", { name: lists.saveChanges });

  // Changed elsewhere: Save changes shows that first, and writes only when pressed again.
  await storeLists(page, [{ ...trip, cities: [lisbon] }, home]);
  await saveChanges.click();
  await expect(editor(page).getByText(lists.changedElsewhere)).toBeVisible();
  await expect(page).toHaveURL(/\?edit=trip$/);
  expect((await storedLists(page))[0].name).toBe("Trip");
  // Changed once more before that press: held again, and the note says so.
  await storeLists(page, [{ ...trip, cities: [oslo] }, home]);
  await saveChanges.click();
  await expect(editor(page).getByText(lists.changedAgain)).toBeVisible();
  expect((await storedLists(page))[0].name).toBe("Trip");
  await saveChanges.click();
  await expect(page).toHaveURL(/\/lists$/);
  const [saved] = await storedLists(page);
  expect(saved.name).toBe("Holiday");
  expect(saved.cities).toHaveLength(2);

  // Changed while the tab was hidden: shown as it is shown again, before any Save.
  await page.goto("/lists?edit=home");
  await nameField(page).fill("House");
  await storeLists(page, [{ ...home, cities: [lisbon] }]);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(editor(page).getByText(lists.changedElsewhere)).toBeVisible();

  // Deleted elsewhere: nothing is written back.
  await storeLists(page, []);
  await saveChanges.click();
  await expect(page.getByText(lists.gone)).toBeVisible();
  expect(await storedLists(page)).toEqual([]);
});

test("keeps the focus in the form when Clear first day disables itself", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip]);
  await page.goto("/lists?edit=trip");
  const clear = editor(page).getByRole("button", { name: lists.clearStart, exact: true });
  await clear.click();
  await expect(clear).toBeDisabled();
  await expect(editor(page).getByLabel(lists.startField)).toBeFocused();
  await expect(editor(page).getByLabel(lists.startField)).toHaveValue("");
});

test("says when the list asked for isn't there", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip]);
  await page.goto("/lists?edit=gone");
  await expect(page.getByText(lists.gone)).toBeVisible();
  await page.getByRole("link", { name: lists.back }).click();
  await expect(cards(page)).toHaveCount(1);
});

test("keeps an edited draft when leaving the editor by any way", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip, home]);
  await page.goto("/lists?edit=trip");
  await nameField(page).fill("Holiday");

  // To Compare and back.
  await nav(page).getByRole("link", { name: messages.views.compare }).click();
  await expect(page).toHaveURL(/\/compare(\?.*)?$/);
  await page.goBack();
  await expect(nameField(page)).toHaveValue("Holiday");

  // The nav's Lists link shows the cards, the list marked.
  await nav(page).getByRole("link", { name: messages.views.lists }).click();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(cards(page).first()).toContainText(lists.unsavedChanges);
  await page.getByRole("button", { name: "Continue editing Trip" }).click();
  await expect(nameField(page)).toHaveValue("Holiday");

  // Through every other view, so Next drops the Lists page, and back.
  for (const [view, path] of [
    [messages.views.compare, /\/compare(\?.*)?$/],
    [messages.views.city, /\/city/],
    [messages.views.route, /\/(\?.*)?$/],
  ] as const) {
    await nav(page).getByRole("link", { name: view }).click();
    await expect(page).toHaveURL(path);
  }
  await expect(page.getByRole("form", { name: /^Edit /, includeHidden: true })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("weather-list-drafts"))).toContain(
    "Holiday",
  );
  await nav(page).getByRole("link", { name: messages.views.lists }).click();
  await expect(cards(page).first()).toContainText(lists.unsavedChanges);
  await page.getByRole("button", { name: "Continue editing Trip" }).click();
  await expect(nameField(page)).toHaveValue("Holiday");

  // Another list starts its own draft.
  await page.goto("/lists?edit=home");
  await expect(nameField(page)).toHaveValue("Home");
  await page.goto("/lists?edit=trip");
  await expect(nameField(page)).toHaveValue("Holiday");
});

test("edits a list's places: their days, order, removing and adding", async ({ page }) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip]);
  await page.goto("/lists?edit=trip");
  const places = editor(page).getByRole("list", { name: lists.places }).getByRole("listitem");
  await expect(places).toHaveCount(2);

  await editor(page)
    .getByRole("combobox", { name: "Visit Lisbon on", exact: true })
    .selectOption({ label: "Day 2 · Tue, Dec 22" });

  // Keyboard dragging: pick up Oslo, move it up one place, drop.
  const handle = editor(page).getByRole("button", { name: "Reorder Oslo" });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await expect(async () => {
    await page.keyboard.press("ArrowUp");
    await expect(page.getByRole("status").filter({ hasText: lisbon.id })).toHaveCount(1, {
      timeout: 200,
    });
  }).toPass();
  await page.keyboard.press("Space");
  await expect(places.first()).toContainText("Oslo");

  await editor(page).getByRole("searchbox", { name: lists.addPlace }).fill("Zagreb");
  await page.getByRole("button", { name: "Add Zagreb, Croatia" }).click();
  await expect(places).toHaveCount(3);
  await editor(page).getByRole("button", { name: "Remove Lisbon" }).click();
  await expect(places).toHaveCount(2);

  await editor(page).getByRole("button", { name: lists.saveChanges }).click();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(cards(page).first()).toContainText("2 locations over 3 days · Oslo → Zagreb");
});

test("Enter in Add a place saves nothing, and removing a place keeps the focus", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip]);
  await page.goto("/lists?edit=trip");
  const places = editor(page).getByRole("list", { name: lists.places }).getByRole("listitem");
  // With a change to save, Enter would submit the form.
  await nameField(page).fill("Holiday");
  const search = editor(page).getByRole("searchbox", { name: lists.addPlace });
  await search.fill("Zagreb");
  await search.press("Enter");
  await page.getByRole("button", { name: "Add Zagreb, Croatia" }).click();
  await expect(places).toHaveCount(3);
  await expect(page).toHaveURL(/\/lists\?edit=trip$/);

  // The next row's Remove, else the one before's, else Add a place.
  const remove = (name: string) => editor(page).getByRole("button", { name: `Remove ${name}` });
  await remove("Lisbon").click();
  await expect(remove("Oslo")).toBeFocused();
  await remove("Zagreb").click();
  await expect(remove("Oslo")).toBeFocused();
  await remove("Oslo").click();
  await expect(places).toHaveCount(0);
  await expect(search).toBeFocused();
});

const save = (page: Page) => page.getByRole("dialog", { name: messages.savedLists.title });
const saveButton = (page: Page) =>
  page
    .locator("aside")
    .filter({ visible: true })
    .getByRole("button", { name: messages.savedLists.saveButton });

test("has nothing to update right after opening a list whose first day is past", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await withLists(page, [{ ...trip, start: "2026-12-01" }]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Trip in Compare cities" }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-19$/);
  await saveButton(page).click();
  await expect(save(page).getByRole("button", { name: "Update “Trip”" })).toBeDisabled();
});

test("warns before an update replaces a change made to the list since it was opened", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Trip in Compare cities" }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-21$/);

  // The list changes on the Lists page while it is open in Compare.
  await nav(page).getByRole("link", { name: messages.views.lists }).click();
  await page.getByRole("button", { name: "Edit Trip" }).click();
  await editor(page).getByRole("button", { name: "Remove Lisbon" }).click();
  await editor(page).getByRole("button", { name: lists.saveChanges }).click();
  await expect(page).toHaveURL(/\/lists$/);

  await nav(page).getByRole("link", { name: messages.views.compare }).click();
  await page
    .locator("aside")
    .filter({ visible: true })
    .getByRole("button", { name: "Remove Oslo" })
    .click();
  await saveButton(page).click();
  await expect(save(page).getByText("Trip was changed since you opened it")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await save(page).getByRole("button", { name: "Update “Trip”" }).click();
  await expect(save(page).getByText("Updated Trip")).toHaveCount(0);

  page.once("dialog", (dialog) => dialog.accept());
  await save(page).getByRole("button", { name: "Update “Trip”" }).click();
  await expect(save(page).getByText("Updated Trip")).toBeVisible();
  await expect(save(page).getByText("Trip was changed since you opened it")).toHaveCount(0);
  await expect(save(page).getByRole("button", { name: "Update “Trip”" })).toBeDisabled();
});

test("reads the list again on Update, asking before replacing a change made since", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await withLists(page, [trip]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Trip in Compare cities" }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-21$/);
  await page
    .locator("aside")
    .filter({ visible: true })
    .getByRole("button", { name: "Remove Oslo" })
    .click();
  await saveButton(page).click();
  const update = save(page).getByRole("button", { name: "Update “Trip”" });
  await expect(update).toBeEnabled();

  // Changed in another tab with the dialog open.
  await storeLists(page, [{ ...trip, start: "2026-12-22" }]);
  const asked: string[] = [];
  page.once("dialog", (dialog) => {
    asked.push(dialog.message());
    void dialog.dismiss();
  });
  await update.click();
  await expect.poll(() => asked).toEqual(["Replace the changes made to Trip since you opened it?"]);
  await expect(save(page).getByText("Trip was changed since you opened it")).toBeVisible();
  expect((await storedLists(page))[0].start).toBe("2026-12-22");

  // Deleted in another tab: nothing is written back.
  await storeLists(page, []);
  await update.click();
  await expect(save(page).getByText(lists.gone)).toBeVisible();
  expect(await storedLists(page)).toEqual([]);
});

test("opens a list saved before routes kept their settings as it always did", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  const lyon = { id: "lyon", name: "Lyon", country: "France", latitude: 45.76, longitude: 4.83 };
  const old = {
    id: "old",
    name: "Old",
    cities: [lisbon, { ...lyon, day: 1 }, { ...oslo, day: 2 }],
    start: "2026-12-21",
  };
  await withLists(page, [old]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Old as a route" }).click();
  await expect(page).toHaveURL(/\/\?from=Lisbon/);
  const address = new URL(page.url()).searchParams;
  expect(address.get("via")).toBeNull();
  expect(address.get("drive")).toBeNull();
  // Its first day, at the hour the route leaves by default, its days ending at nights.
  expect(address.get("depart")).toBe("2026-12-21T10:00");
  expect(address.getAll("night").map((night) => night.split(",")[0])).toEqual(["Lyon"]);
});

test("keeps a list's route settings through an update from Compare cities", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  const lyon = { id: "lyon", name: "Lyon", country: "France", latitude: 45.76, longitude: 4.83 };
  const places = { cities: [lisbon, lyon, { ...oslo, day: 2 }], start: "2026-12-21" };
  const address = new URLSearchParams({
    from: "Lisbon,Portugal,38.71667,-9.13333",
    to: "Oslo,Norway,59.91273,10.74609",
    depart: "2026-12-21T10:00",
    drive: "8",
  }).toString();
  const routed = {
    id: "routed",
    name: "Routed",
    ...places,
    route: { address, stamp: placesStamp(places) },
  };
  await withLists(page, [routed]);
  await page.goto("/lists");
  await page.getByRole("button", { name: "Open Routed in Compare cities" }).click();
  await expect(page).toHaveURL(/\/compare\?date=2026-12-21$/);
  await page
    .locator("aside")
    .filter({ visible: true })
    .getByRole("button", { name: "Remove Lyon" })
    .click();
  await saveButton(page).click();
  await save(page).getByRole("button", { name: "Update “Routed”" }).click();
  await expect(save(page).getByText("Updated Routed")).toBeVisible();
  await page.keyboard.press("Escape");

  await nav(page).getByRole("link", { name: messages.views.lists }).click();
  await page.getByRole("button", { name: "Open Routed as a route" }).click();
  await expect(page).toHaveURL(/\/\?from=Lisbon/);
  expect(new URL(page.url()).searchParams.get("drive")).toBe("8");
});
