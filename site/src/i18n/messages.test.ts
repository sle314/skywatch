import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { CONDITIONS } from "@/weather/conditions";

describe("messages", () => {
  const t = createTranslator({ locale: "en", messages });

  it("pluralises counts", () => {
    expect(t("cities.count", { count: 1 })).toBe("1 location");
    expect(t("cities.count", { count: 1200 })).toBe("1,200 locations");
    expect(t("forecast.compareSubtitle", { count: 0 })).toBe("Add a city to compare forecasts");
    expect(t("forecast.compareSubtitle", { count: 3 })).toBe("3 locations on the same day");
    expect(t("forecast.compareSubtitle", { count: 1 })).toBe("1 location on the same day");
  });

  it("names each theme", () => {
    expect(t("theme.name", { theme: "light" })).toBe("Light theme");
    expect(t("theme.name", { theme: "system" })).toBe("System theme");
  });

  it("holds the root error page's texts, kept in their own file", () => {
    expect(t("error.retry")).toBe("Try again");
  });

  it("names every weather condition", () => {
    for (const name of Object.values(CONDITIONS)) {
      expect(t(`conditions.${name}`)).not.toContain("conditions.");
    }
  });
});
