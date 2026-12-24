import { describe, expect, it } from "vitest";
import { parseCompareLayout } from "@/forecast/compare-layout.helpers";

describe("parseCompareLayout", () => {
  it("reads each stored layout", () => {
    expect(parseCompareLayout("compact")).toBe("compact");
    expect(parseCompareLayout("full")).toBe("full");
  });

  it("reads nothing stored, junk and another casing as full", () => {
    expect(parseCompareLayout(null)).toBe("full");
    expect(parseCompareLayout("{grid}")).toBe("full");
    expect(parseCompareLayout("Compact")).toBe("full");
  });
});
