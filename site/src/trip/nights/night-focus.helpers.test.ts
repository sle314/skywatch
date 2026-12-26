import { describe, expect, it } from "vitest";
import { chosenStep } from "@/trip/nights/night-focus.helpers";

describe("chosenStep", () => {
  const before = ["night before"];
  const after = ["night after"];
  const old = { id: "old" };
  const found = { id: "new" };
  const now = { nights: after, route: old, placed: true, routesFailed: false };

  it("follows a night chosen on the route once the nights change and the stops are placed", () => {
    const chosen = { nights: before, route: null, away: false };
    expect(chosenStep(chosen, { ...now, nights: before })).toBe("wait");
    expect(chosenStep(chosen, { ...now, placed: false })).toBe("wait");
    expect(chosenStep(chosen, now)).toBe("night");
  });

  it("waits through a new search for the night, then follows it", () => {
    const chosen = { nights: before, route: old, away: false };
    expect(chosenStep(chosen, now)).toBe("wait");
    expect(chosenStep(chosen, { ...now, route: null, placed: false })).toBe("away");
    const away = { ...chosen, away: true };
    expect(chosenStep(away, { ...now, route: found, placed: false })).toBe("away");
    expect(chosenStep(away, { ...now, route: found })).toBe("night");
  });

  it("gives up on the night when its search fails, or the old route is back", () => {
    const chosen = { nights: before, route: old, away: true };
    expect(chosenStep(chosen, { ...now, route: null, placed: false, routesFailed: true })).toBe(
      "routes",
    );
    expect(chosenStep(chosen, { ...now, nights: ["back"] })).toBe("search");
  });
});
