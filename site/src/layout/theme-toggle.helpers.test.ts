import { describe, expect, it } from "vitest";
import { nextTheme, themeToggleLabels } from "@/layout/theme-toggle.helpers";

describe("nextTheme", () => {
  it("cycles system, light, dark and back to system", () => {
    expect(nextTheme("system")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("system");
  });
});

describe("themeToggleLabels", () => {
  it("names the current theme, and the toggle after it", () => {
    const t = (key: string, values?: Record<string, string | number>) =>
      `${key}(${Object.values(values ?? {}).join()})`;
    expect(themeToggleLabels("dark", t)).toEqual({
      title: "theme.name(dark)",
      label: "theme.toggle(theme.name(dark))",
    });
  });
});
