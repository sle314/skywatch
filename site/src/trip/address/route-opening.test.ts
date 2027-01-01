import { describe, expect, it } from "vitest";
import { routeOpenings } from "@/trip/address/route-opening";

const tie = {
  id: "list-1",
  stamp: "stamp",
  openedStart: null,
  openedTicks: [],
  places: "",
  opened: true,
};

describe("routeOpenings", () => {
  it("tells a trip opened from a list as chosen until the route view shows it", () => {
    expect(routeOpenings.unshown()).toBe(false);
    routeOpenings.open(tie, "spacing=75");
    expect(routeOpenings.unshown()).toBe(true);
    routeOpenings.shown();
    expect(routeOpenings.unshown()).toBe(false);
  });
});
