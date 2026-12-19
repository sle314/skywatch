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
