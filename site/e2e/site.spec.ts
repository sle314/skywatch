import { expect, test } from "@playwright/test";
import messages from "../messages/en.json" with { type: "json" };
import { fakeOpenMeteo } from "./open-meteo";

test("switches theme", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  const html = page.locator("html");
  const themeButton = page.getByRole("button", { name: /Change theme/ });
  await themeButton.click(); // system → light
  await expect(html).not.toHaveClass(/dark/);
  await themeButton.click(); // light → dark
  await expect(html).toHaveClass(/dark/);
});

test("the old comparison address leads to the start page", async ({ page }) => {
  await fakeOpenMeteo(page);
  await page.goto("/all-cities?date=2026-12-20");
  await expect(page).toHaveURL(/\/\?date=2026-12-20$/);
  await expect(page.getByRole("heading", { name: "Sunday" })).toBeVisible();
});

test("an unknown address shows the not-found page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: messages.notFound.title })).toBeVisible();
});

test("without the account variables there is no sign-in", async ({ page, request }) => {
  await fakeOpenMeteo(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: messages.forecast.compareTitle })).toBeVisible();
  await expect(page.getByRole("button", { name: /Change theme/ })).toBeVisible();
  await expect(page.getByRole("button", { name: messages.account.signIn })).toHaveCount(0);
  for (const path of ["session", "providers", "signin", "error"]) {
    expect((await request.get(`/api/auth/${path}`)).status()).toBe(404);
  }
});

test("without the account variables a sign-in error in the address shows nothing", async ({
  page,
}) => {
  await fakeOpenMeteo(page);
  await page.goto("/?error=OAuthCallbackError");
  await expect(page.getByRole("heading", { name: messages.forecast.compareTitle })).toBeVisible();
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
