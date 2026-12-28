import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEPARTURE, HOUR_MS, point, t, trip, ZONE } from "@/trip/graph/graph.fixture";
import { graphPoints, graphSummary } from "@/trip/graph/graph-points.helpers";
import { hourlyStops } from "@/trip/stops/stops.fixture";

beforeEach(() => vi.stubEnv("TZ", ZONE));
afterEach(() => vi.unstubAllEnvs());

describe("graphPoints", () => {
  it("carries every kind of weather to watch for each hour brings, ticked or not", () => {
    const stops = hourlyStops(3);
    const weather = [{}, { code: 45 }, { code: 66, temperature: -1, windGusts: 70 }];
    const { times, forecast } = trip(stops, [], (index) => weather[index] ?? {});
    const points = graphPoints(stops, times.arrivals, forecast.hours, forecast.days, t);
    expect(points.map((each) => each.highlights)).toEqual([[], ["fog"], ["rain", "ice", "wind"]]);
  });
});

describe("graphSummary", () => {
  it("names the wettest stop and the range of temperatures", () => {
    const points = [
      point({ temperature: 4.4, rain: 0.2 }),
      point({
        index: 3,
        name: "Milan",
        time: DEPARTURE + 7 * HOUR_MS,
        rain: 2.4,
        temperature: 11.6,
      }),
      point({ index: 4, name: "Turin", rain: 2.4, temperature: 8 }),
    ];
    expect(graphSummary(points, t, ZONE)).toBe("Wettest: 2.4 mm at Milan, Sat 15:00; 4 to 12 °C");
    // Every point the same hour: no hour to name.
    const wet = [point({ rain: 2.4 }), point({ temperature: 6 })];
    expect(graphSummary(wet, t, ZONE, { now: true })).toBe("Wettest: 2.4 mm at Zagreb; 6 to 10 °C");
  });

  it("never says dry while a stop's rain amount is unknown", () => {
    const unknown = [point({ rain: 0.01 }), point({ rain: null, temperature: 6 })];
    expect(graphSummary(unknown, t, ZONE)).toBe("Rain amounts unknown for some stops; 6 to 10 °C");
    expect(graphSummary(unknown, t, ZONE, { until: "Lyon" })).toBe(
      "Rain amounts unknown for some stops; 6 to 10 °C; forecast until Lyon",
    );
    // A known amount above 0 is still the wettest.
    expect(graphSummary([...unknown, point({ rain: 2.4 })], t, ZONE)).toBe(
      "Wettest: 2.4 mm at Zagreb, Sat 08:00; 6 to 10 °C",
    );
  });

  it("says when it stays dry, only as far as the forecast reaches and for the stops shown", () => {
    const dry = [point({ rain: 0.01 }), point({ temperature: 6 })];
    expect(graphSummary(dry, t, ZONE)).toBe("No rain on the way; 6 to 10 °C");
    expect(graphSummary(dry, t, ZONE, { until: "Lyon" })).toBe(
      "No rain; 6 to 10 °C; forecast until Lyon",
    );
    expect(graphSummary([point({})], t, ZONE, { until: "Lyon" })).toBe(
      "No rain; 10 °C; forecast until Lyon",
    );
    const wet = [point({ rain: 2.4 })];
    expect(graphSummary(wet, t, ZONE, { until: "Lyon" })).toBe(
      "Wettest: 2.4 mm at Zagreb, Sat 08:00; 10 °C; forecast until Lyon",
    );
    expect(graphSummary(dry, t, ZONE, { unshown: 1 })).toBe(
      "No rain at the stops shown; 6 to 10 °C; 1 stop without a forecast",
    );
    expect(graphSummary(dry, t, ZONE, { until: "Lyon", unshown: 2 })).toBe(
      "No rain at the stops shown; 6 to 10 °C; forecast until Lyon; 2 stops without a forecast",
    );
  });
});
