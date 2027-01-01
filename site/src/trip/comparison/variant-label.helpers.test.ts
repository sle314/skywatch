import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { columnLabels, variantLabel } from "@/trip/comparison/variant-label.helpers";

const t = createTranslator({ locale: "en", messages });
const trip = (depart: string, extra = "") =>
  `from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=${encodeURIComponent(depart)}${extra}`;
const base = trip("2026-12-19T10:00");

describe("variantLabel", () => {
  it("names the first two differences from column 1, then how many more", () => {
    expect(variantLabel(base, trip("2026-12-20T10:00"), t)).toMatch(/^Leaves Sun/);
    expect(variantLabel(base, trip("2026-12-19T10:00", "&route=1&drive=6"), t)).toBe(
      "Route 2 · 6 h a day",
    );
    expect(variantLabel(base, trip("2026-12-19T10:00", "&route=1&drive=6&spacing=75"), t)).toBe(
      "Route 2 · 6 h a day + 1 more",
    );
    expect(variantLabel(base, base, t)).toBe("Same as trip 1");
  });
});

describe("columnLabels", () => {
  it("names column 1 by its departure and the empty column not at all", () => {
    const [first, second, empty] = columnLabels(
      [base, trip("2026-12-19T12:00"), null],
      new Date("2026-12-19T08:00:00Z"),
      t,
    );
    expect(first).toMatch(/10:00/);
    expect(second).toMatch(/^Leaves 12:00/);
    expect(empty).toBeNull();
  });
});
