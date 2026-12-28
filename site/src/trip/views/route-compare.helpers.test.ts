import { describe, expect, it } from "vitest";
import { routeCompareDates, routeCompareStart } from "@/trip/views/route-compare.helpers";

const zagreb = { id: "a", name: "Zagreb", country: "Croatia", latitude: 45.8, longitude: 16 };
const graz = { id: "b", name: "Graz", country: "Austria", latitude: 47.1, longitude: 15.4, day: 1 };
const dates = ["2026-12-19", "2026-12-20", "2026-12-21"];

describe("routeCompareStart", () => {
  it("opens on the route's first day, moved into the days the stepper offers", () => {
    const cities = [zagreb, graz];
    expect(routeCompareStart({ cities, start: "2026-12-20" }, dates).date).toBe("2026-12-20");
    expect(routeCompareStart({ cities, start: "2026-12-17" }, dates).date).toBe("2026-12-19");
    expect(routeCompareStart({ cities, start: "2027-01-09" }, dates).date).toBe("2026-12-21");
    expect(routeCompareStart({ cities }, dates).date).toBeNull();
  });
});

describe("routeCompareDates", () => {
  it("steps through and asks the same dates, from today to a day short of the forecast's last", () => {
    const { dates, asked } = routeCompareDates(new Date(2026, 11, 19, 10));
    expect(dates).toHaveLength(15);
    expect(asked).toEqual({ from: "2026-12-19", to: "2027-01-02" });
    expect([dates[0], dates.at(-1)]).toEqual([asked.from, asked.to]);
  });
});
