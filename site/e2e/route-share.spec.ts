import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./csp";
import { fakeOpenMeteo } from "./open-meteo";
import { daySections, sharedTrip, trip } from "./route.helpers";
import { fakeRouteApi } from "./routes-api";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** A drawn day is tens of KB; a blank card compresses to almost nothing. */
const LEAST_PNG_BYTES = 20_000;

const dayLabel = (text: string) => text.replace("{day}", "2");

/** Opens a two-day trip and waits for day 2's Share button, which shows once it has weather. */
async function openTrip(page: Page) {
  await fakeOpenMeteo(page, { anyForecast: "forecast-oslo" });
  await fakeRouteApi(page);
  await page.goto(`${sharedTrip}&depart=2026-12-20T10%3A00&drive=8`);
  const share = daySections(page)
    .nth(1)
    .getByRole("button", { name: dayLabel(trip.shareDay) });
  await expect(share).toBeVisible();
  return share;
}

test("downloads a day as a picture on a desktop", async ({ page }) => {
  const share = await openTrip(page);
  await expect(daySections(page).nth(1)).toHaveAccessibleName("Day 2 · Mon, Dec 21");
  const downloading = page.waitForEvent("download");
  await share.click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("skywatch-day-2-2026-12-21.png");
  const bytes = await readFile(await download.path());
  expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  expect(bytes.readUInt32BE(16)).toBe(1080);
  expect(bytes.readUInt32BE(20)).toBeGreaterThan(1000);
  expect(bytes.length).toBeGreaterThan(LEAST_PNG_BYTES);
});

test("still makes the picture when the page's font fails to load", async ({ page }) => {
  await page.route("**/*.woff2", (route) => route.abort());
  const share = await openTrip(page);
  const downloading = page.waitForEvent("download");
  await share.click();
  expect((await downloading).suggestedFilename()).toBe("skywatch-day-2-2026-12-21.png");
});

/** Fakes a phone's share sheet, recording each file shared. The tap counts as active until the
 * first share, so a slow machine's draw never turns a plain share into a second tap, while a
 * picture drawn again after it would wait for yet another tap. `tap` "refused" refuses that first
 * share, as a phone does once a slow draw has outlasted the tap; "spent" has the tap spent before
 * the draw ends. */
async function fakeShareSheet(page: Page, tap: "active" | "refused" | "spent") {
  await page.addInitScript((mode) => {
    const shared: { name: string; type: string; size: number }[] = [];
    let active = mode !== "spent";
    let refusing = mode === "refused";
    Object.assign(window, { sharedFiles: shared });
    Object.defineProperty(navigator, "userActivation", {
      value: {
        get isActive() {
          return active;
        },
      },
    });
    Object.assign(navigator, {
      canShare: () => true,
      share: async ({ files = [] }: ShareData) => {
        active = false;
        if (refusing) {
          refusing = false;
          throw new DOMException("", "NotAllowedError");
        }
        for (const file of files)
          shared.push({ name: file.name, type: file.type, size: file.size });
      },
    });
  }, tap);
}

/** Each file shared so far, its size told only as whether a drawn day could be that big. */
const sharedFiles = (page: Page) =>
  page.evaluate(
    (least) =>
      (
        window as unknown as { sharedFiles: { name: string; type: string; size: number }[] }
      ).sharedFiles.map(({ size, ...file }) => ({ ...file, drawn: size > least })),
    LEAST_PNG_BYTES,
  );

const DAY_2_FILE = { name: "skywatch-day-2-2026-12-21.png", type: "image/png", drawn: true };

test.describe("on a phone", () => {
  // A touch screen, so `(pointer: coarse)` matches.
  test.use({ hasTouch: true });

  test("hands the picture to the share sheet", async ({ page }) => {
    await fakeShareSheet(page, "active");
    let downloads = 0;
    page.on("download", () => {
      downloads++;
    });
    const share = await openTrip(page);
    await share.tap();
    await expect.poll(() => sharedFiles(page)).toEqual([DAY_2_FILE]);
    expect(downloads).toBe(0);
  });

  for (const tap of ["refused", "spent"] as const) {
    test(`keeps the picture for a second tap, which shares it, when the tap was ${tap}`, async ({
      page,
    }) => {
      await fakeShareSheet(page, tap);
      const share = await openTrip(page);
      await share.tap();
      const ready = daySections(page)
        .nth(1)
        .getByRole("button", { name: dayLabel(trip.shareDayReady) });
      await expect(ready).toBeVisible();
      await ready.tap();
      await expect.poll(() => sharedFiles(page)).toEqual([DAY_2_FILE]);
      await expect(share).toBeVisible();
    });
  }
});
