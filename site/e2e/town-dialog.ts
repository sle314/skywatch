import type { Page } from "@playwright/test";
import { expect } from "./csp";

/** Closed in the page, a town's forecast dialog takes its history entry back a moment later. */
export const entryGone = (page: Page) =>
  expect.poll(() => page.evaluate(() => window.history.state?.townDialog)).toBeUndefined();
