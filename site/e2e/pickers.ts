import type { Page } from "@playwright/test";

/** How the browser answers a date field's `showPicker`: opening it, refusing it, or lacking it. */
export type PickerSupport = "opens" | "refuses" | "missing";

/** Replaces `showPicker` from the start, answering how many times it was asked. */
export async function stubPicker(page: Page, support: PickerSupport = "opens") {
  await page.addInitScript((mode) => {
    const asked = { count: 0 };
    Object.assign(window, { pickersAsked: asked });
    if (mode === "missing") {
      Reflect.deleteProperty(HTMLInputElement.prototype, "showPicker");
      return;
    }
    HTMLInputElement.prototype.showPicker = () => {
      asked.count += 1;
      if (mode === "refuses") throw new DOMException("No user activation", "NotAllowedError");
    };
  }, support);
  return () =>
    page.evaluate(
      () => (window as unknown as { pickersAsked: { count: number } }).pickersAsked.count,
    );
}
