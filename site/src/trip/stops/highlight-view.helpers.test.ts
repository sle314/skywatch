import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { canHighlight, highlightOptions } from "@/trip/stops/highlight-view.helpers";

const t = createTranslator({ locale: "en", messages });

describe("canHighlight", () => {
  it("offers the checkboxes while loading, then only with some weather to colour", () => {
    const shown = [{ weather: null }, { weather: {} }];
    const none = [{ weather: null }, { weather: null }];
    expect(canHighlight("loading", none)).toBe(true);
    expect(canHighlight("done", shown)).toBe(true);
    expect(canHighlight("done", none)).toBe(false);
    expect(canHighlight("failed", shown)).toBe(false);
  });
});

describe("highlightOptions", () => {
  it("gives a checkbox per kind, in order, ticked as chosen", () => {
    expect(highlightOptions(["snow", "heat"], t)).toEqual([
      { type: "rain", label: "Rain", checked: false },
      { type: "snow", label: "Snow", checked: true },
      { type: "ice", label: "Ice", checked: false },
      { type: "wind", label: "Strong wind", checked: false },
      { type: "fog", label: "Fog", checked: false },
      { type: "heat", label: "Heat", checked: true },
    ]);
  });
});
