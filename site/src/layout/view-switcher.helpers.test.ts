import { describe, expect, it } from "vitest";
import { viewSwitcherView } from "@/layout/view-switcher.helpers";

const t = (key: string) => key;

describe("viewSwitcherView", () => {
  it("marks the current view", () => {
    expect(viewSwitcherView("city", t).map((link) => link.current)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(viewSwitcherView("lists", t).map((link) => link.href)).toEqual([
      "/",
      "/city",
      "/route",
      "/lists",
    ]);
    expect(viewSwitcherView("lists", t).at(-1)).toMatchObject({
      label: "views.lists",
      current: true,
    });
  });
});
