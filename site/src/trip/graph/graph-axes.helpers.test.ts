import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trip, ZONE } from "@/trip/graph/graph.fixture";
import { kmAxis, timeAxis } from "@/trip/graph/graph-axes.helpers";
import { GRAPH_LAYOUT } from "@/trip/graph/graph-layout.helpers";
import { everyStopBetween, hourlyStops } from "@/trip/stops/stops.fixture";

beforeEach(() => vi.stubEnv("TZ", ZONE));
afterEach(() => vi.unstubAllEnvs());

describe("timeAxis", () => {
  it("squeezes each night to a narrow band, whatever its length", () => {
    // 4 h a day: nights at Town 4 and Town 8, each from 12:00 to 08:00 the next morning.
    const { timeline, times } = trip(hourlyStops(10), [4, 8]);
    const axis = timeAxis(timeline, times);
    expect(axis.stretches.map((stretch) => stretch.last)).toEqual([4, 8, 9]);
    expect(axis.stopX(0)).toBe(GRAPH_LAYOUT.left);
    const plot = GRAPH_LAYOUT.right - GRAPH_LAYOUT.left;
    expect(axis.band).toBeCloseTo(plot * 0.04, 1);
    const hourWidth = axis.stopX(4) - axis.stopX(3);
    expect(hourWidth).toBeCloseTo((plot - 2 * plot * 0.04) / 9, 0);
    // From the night's stop to the next: the band and the hour driven, not the 20 h waited.
    expect(axis.stopX(5) - axis.stopX(4)).toBeCloseTo(axis.band + hourWidth, 0);
    expect(axis.stopX(9)).toBeCloseTo(GRAPH_LAYOUT.right, 0);
  });

  it("keeps nights to half the plot however many there are", () => {
    // 0.5 h a day over 30 h: a night at every stop.
    const { timeline, times } = trip(hourlyStops(31), everyStopBetween(hourlyStops(31)));
    const axis = timeAxis(timeline, times);
    const plot = GRAPH_LAYOUT.right - GRAPH_LAYOUT.left;
    // The band is drawn to a tenth of a unit.
    expect(axis.band * (axis.stretches.length - 1)).toBeCloseTo(plot / 2, -1);
    expect(axis.stopX(30)).toBeCloseTo(GRAPH_LAYOUT.right, 0);
  });
});

describe("kmAxis", () => {
  it("places each stop by its km from the first, across the plot", () => {
    const stops = hourlyStops(5);
    const axis = kmAxis(stops);
    expect(axis.stopX(0)).toBe(GRAPH_LAYOUT.left);
    expect(axis.stopX(4)).toBe(GRAPH_LAYOUT.right);
    expect(axis.stopX(1)).toBeCloseTo(
      GRAPH_LAYOUT.left + (GRAPH_LAYOUT.right - GRAPH_LAYOUT.left) / 4,
      1,
    );
    expect(axis.stretches).toEqual([{ first: 0, last: 4 }]);
  });
});
