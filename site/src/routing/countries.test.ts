import { describe, expect, it } from "vitest";
import { alpha2 } from "@/routing/countries";

describe("alpha2", () => {
  it("turns three-letter codes into two", () => {
    expect(alpha2("HRV")).toBe("HR");
    expect(alpha2("prt")).toBe("PT");
    expect(alpha2("XKX")).toBe("XK");
  });

  it("keeps two-letter codes and rejects unknown ones", () => {
    expect(alpha2("si")).toBe("SI");
    expect(alpha2("ZZZ")).toBeNull();
    expect(alpha2("")).toBeNull();
  });
});
