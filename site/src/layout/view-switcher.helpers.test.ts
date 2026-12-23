import { describe, expect, it } from "vitest";
import { viewSwitcherView } from "@/layout/view-switcher.helpers";

const t = (key: string) => key;

describe("viewSwitcherView", () => {
  it("marks the current view", () => {
    expect(viewSwitcherView("city", t).map((link) => link.current)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(viewSwitcherView("route", t)[0]).toMatchObject({ view: "route", current: true });
    expect(viewSwitcherView("lists", t).map((link) => link.href)).toEqual([
      "/",
      "/compare",
      "/city",
      "/lists",
    ]);
    expect(viewSwitcherView("lists", t).at(-1)).toMatchObject({
      label: "views.lists",
      current: true,
    });
  });
});
