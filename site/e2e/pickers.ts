import type { Page } from "@playwright/test";

/** Replaces a date field's `showPicker` from the start, answering how many times it was asked. */
export async function stubPicker(page: Page) {
  await page.addInitScript(() => {
    const asked = { count: 0 };
    Object.assign(window, { pickersAsked: asked });
    HTMLInputElement.prototype.showPicker = () => {
      asked.count += 1;
    };
  });
  return () =>
    page.evaluate(
      () => (window as unknown as { pickersAsked: { count: number } }).pickersAsked.count,
    );
}
