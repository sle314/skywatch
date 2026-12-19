import { describe, expect, it } from "vitest";
import { viewSwitcherView } from "@/forecast/view-switcher.helpers";

const t = (key: string) => key;

describe("viewSwitcherView", () => {
  it("marks the current view", () => {
    expect(viewSwitcherView("city", t).map((link) => link.current)).toEqual([false, true, false]);
    expect(viewSwitcherView("route", t).map((link) => link.href)).toEqual(["/", "/city", "/route"]);
  });
});
