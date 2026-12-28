import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { point, RAIN, TEMPERATURE, t, ZONE } from "@/trip/graph/graph.fixture";
import { CHAR_WIDTH } from "@/trip/graph/graph-labels.helpers";
import { GRAPH_LAYOUT } from "@/trip/graph/graph-layout.helpers";
import { rainScale, temperatureScale } from "@/trip/graph/graph-scales.helpers";
import { rainText } from "@/weather/describe";

beforeEach(() => vi.stubEnv("TZ", ZONE));
afterEach(() => vi.unstubAllEnvs());

describe("rainScale", () => {
  it("draws up to 2 mm at least, else up to the wettest hour rounded to clean ticks", () => {
    const light = rainScale([point({ rain: 0.4 })]);
    expect(light.top).toBe(2);
    expect(light.ticks).toEqual([0, 1, 2]);
    expect(light.y(0)).toBe(RAIN.bottom);
    expect(light.y(2)).toBe(RAIN.top);
    expect(rainScale([point({ rain: 5 }), point({ rain: 1 })]).top).toBe(5);
    const top = (rain: number) => rainScale([point({ rain })]).top;
    expect([2.4, 3.1, 7.3, 12, 27, 140].map(top)).toEqual([3, 4, 8, 15, 30, 200]);
    expect(rainScale([point({ rain: 12 })]).ticks).toEqual([0, 7.5, 15]);
    // In a panel given: between its edges, on the same rounded top.
    const panel = rainScale([point({ rain: 3.4 })], { top: 26, bottom: 40 });
    expect(panel.top).toBe(4);
    expect(panel.y(0)).toBe(40);
    expect(panel.y(4)).toBe(26);
    expect(panel.y(2)).toBe(33);
  });

  it("leaves room left of the plot for the widest rain and temperature labels", () => {
    const labels = [7.5, 15, 20, 100, 150].flatMap((value) =>
      rainScale([point({ rain: value })]).ticks.map((tick) => rainText(tick, t)),
    );
    labels.push(t("day.degrees", { value: -20 }));
    const widest = Math.max(...labels.map((label) => label.length * CHAR_WIDTH));
    expect(widest).toBeLessThanOrEqual(GRAPH_LAYOUT.tickX);
    expect(labels).not.toContain("1.3 mm");
  });
});

describe("temperatureScale", () => {
  it("ticks round degrees around the coldest and warmest, at most five, in a panel given", () => {
    const points = [point({ temperature: 4.2 }), point({ temperature: 11.6 })];
    const scale = temperatureScale(points);
    expect(scale.ticks).toEqual([4, 6, 8, 10, 12]);
    expect(scale.y(4)).toBe(TEMPERATURE.bottom);
    expect(scale.y(12)).toBe(TEMPERATURE.top);
    const wide = temperatureScale([point({ temperature: -12 }), point({ temperature: 31 })]);
    expect(wide.ticks).toEqual([-20, 0, 20, 40]);
    // At least 4 degrees when every stop is as warm.
    expect(temperatureScale([point({ temperature: 12.6 })]).ticks).toEqual([10, 12, 14, 16]);
    const panel = temperatureScale(points, { top: 2, bottom: 22 });
    expect(panel.ticks).toEqual(scale.ticks);
    expect(panel.y(4)).toBe(22);
    expect(panel.y(12)).toBe(2);
    expect(panel.y(8)).toBe(12);
  });
});
