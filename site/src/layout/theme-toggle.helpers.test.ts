import { describe, expect, it } from "vitest";
import { nextTheme } from "@/layout/theme-toggle.helpers";

describe("nextTheme", () => {
  it("cycles system, light, dark and back to system", () => {
    expect(nextTheme("system")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("system");
  });
});
