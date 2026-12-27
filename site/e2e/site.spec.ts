import messages from "../messages/en.json" with { type: "json" };
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import { fakeRouteApi } from "./routes-api";

const zagrebToLisbon =
  "from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333";

test("switches theme, or picks one from the menu", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  const html = page.locator("html");
  await page.getByRole("button", { name: /Switch to Light/ }).click();
  await page.getByRole("button", { name: /Switch to Dark/ }).click();
  await expect(html).toHaveClass(/dark/);
  await page.getByRole("button", { name: messages.theme.choose }).click();
  await page.getByRole("menuitemradio", { name: messages.theme.light }).click();
  await expect(html).not.toHaveClass(/dark/);
});

test("a long trip scrolls in the page's one scroller, never the whole document too", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`/?${zagrebToLisbon}&depart=2026-12-21T06%3A00&drive=8`);
  await expect(page.getByRole("listitem").filter({ hasText: "Lisbon" }).first()).toBeAttached();
  const { scrollHeight, clientHeight } = await page.evaluate(() => {
    const { scrollHeight, clientHeight } = document.documentElement;
    return { scrollHeight, clientHeight };
  });
  expect(scrollHeight).toBeLessThanOrEqual(clientHeight);
});

test("the start page is the route view", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: messages.trip.title, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: messages.views.route })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("the route's old address leads to the start page with its trip", async ({ page }) => {
  await fakeOpenMeteo(page);
  await fakeRouteApi(page);
  await page.goto(`/route?${zagrebToLisbon}&depart=2026-12-20T12%3A00`);
  await expect(page).toHaveURL(new RegExp(`/\\?${zagrebToLisbon}&depart=2026-12-20T12%3A00$`));
  await expect(
    page.getByRole("list", { name: messages.trip.routes, exact: true }).getByRole("button"),
  ).toHaveCount(2);
});

test("an old comparison address with a day leads to Compare cities", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/?date=2026-12-20");
  await expect(page).toHaveURL(/\/compare\?date=2026-12-20$/);
  await expect(page.getByRole("heading", { name: "Sunday" })).toBeVisible();
});

test("the comparison's oldest address leads to Compare cities", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/all-cities?date=2026-12-20");
  await expect(page).toHaveURL(/\/compare\?date=2026-12-20$/);
  await expect(page.getByRole("heading", { name: "Sunday" })).toBeVisible();
});

test("the site's name leads to the start page", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/compare");
  await page.getByRole("link", { name: messages.site.name }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: messages.trip.title, level: 1 })).toBeVisible();
});

test("an unknown address shows the not-found page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: messages.notFound.title })).toBeVisible();
});

test("without the account variables there is no sign-in", async ({ page, request }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: messages.trip.title, level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: messages.theme.choose })).toBeVisible();
  await expect(page.getByRole("button", { name: messages.account.signIn })).toHaveCount(0);
  for (const path of ["get-session", "callback/google", "session"]) {
    expect((await request.get(`/api/auth/${path}`)).status()).toBe(404);
  }
  for (const path of ["sign-in/social", "sign-out"]) {
    expect((await request.post(`/api/auth/${path}`)).status()).toBe(404);
  }
});

test("without the account variables a sign-in error in the address shows nothing", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await page.goto("/?signInFailed=1&error=access_denied");
  await expect(page.getByRole("heading", { name: messages.trip.title, level: 1 })).toBeVisible();
  await expect(page.getByText(messages.account.signInFailed)).toHaveCount(0);
});

test("the header links to the privacy page", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  await page.getByRole("link", { name: messages.site.privacy }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: messages.privacy.title })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: messages.privacy.deleting.heading }),
  ).toBeVisible();
});

test("every page sends a content security policy and a permissions policy", async ({ page }) => {
  await fakeOpenMeteo(page);
  for (const path of ["/", "/compare", "/city", "/lists", "/privacy"]) {
    const response = await page.goto(path);
    const headers = response?.headers() ?? {};
    expect(headers["content-security-policy"], path).toContain("object-src 'none'");
    expect(headers["content-security-policy"], path).toContain("https://tile.openstreetmap.org");
    expect(headers["content-security-policy"], path).toContain("https://lh3.googleusercontent.com");
    expect(headers["content-security-policy"], path).not.toContain("*.googleusercontent.com");
    expect(headers["permissions-policy"], path).toContain("camera=()");
    expect(headers["cross-origin-opener-policy"], path).toBe("same-origin");
  }
});

test("the first Tab shows a link that skips to the page's content", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: messages.site.skipToContent });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});
