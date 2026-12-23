import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import {
  CHAR_WIDTH,
  GRAPH,
  GRAPH_LAYOUT,
  type GraphPoint,
  graphPoints,
  graphSummary,
  kmAxis,
  midnightsBetween,
  rainScale,
  routeGraph,
  routeGraphNow,
  temperatureScale,
  timeAxis,
} from "@/trip/route-graph.helpers";
import type { Stop } from "@/trip/stops";
import { everyStopBetween } from "@/trip/stops.fixture";
import { dayTimeline, stopTimes } from "@/trip/timeline";
import { rainText } from "@/weather/describe";
import { nearestHour } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });
const ZONE = "UTC";
const HOUR = 3600;
const HOUR_MS = HOUR * 1000;
// Sat 19 Dec 2026, 08:00 UTC.
const DEPARTURE = Date.UTC(2026, 11, 19, 8);

beforeEach(() => vi.stubEnv("TZ", ZONE));
afterEach(() => vi.unstubAllEnvs());

/** A stop every hour of driving, `count` in all. */
function hourlyStops(count: number): Stop[] {
  const kind = (index: number): Stop["kind"] =>
    index === 0 ? "start" : index === count - 1 ? "end" : "town";
  return Array.from({ length: count }, (_, index) => ({
    id: `s${index}`,
    kind: kind(index),
    name: index === 0 ? "Zagreb" : index === count - 1 ? "Lisbon" : `Town ${index}`,
    countryCode: "HR",
    latitude: 0,
    longitude: 0,
    km: index * 100,
    seconds: index * HOUR,
    altitude: null,
  }));
}

const weather = (time: number, overrides: Partial<TimedWeather> = {}): TimedWeather => ({
  time,
  temperature: 10,
  code: 0,
  precipitation: 0,
  precipitationProbability: 5,
  windSpeed: 10,
  windGusts: null,
  ...overrides,
});

const point = (overrides: Partial<GraphPoint>): GraphPoint => ({
  index: 0,
  name: "Zagreb",
  time: DEPARTURE,
  rain: 0,
  chance: 0,
  temperature: 10,
  snow: false,
  code: 0,
  highlights: [],
  ...overrides,
});

/** The trip's times, its days ending at the `overnights`, and, for each stop, its arrival hour's
 * weather from `at(index)`. */
function trip(
  stops: Stop[],
  overnights: number[],
  at: (index: number) => Partial<TimedWeather> | null = () => ({}),
  departure = DEPARTURE,
) {
  const timeline = dayTimeline(stops, overnights);
  const times = stopTimes(timeline, departure);
  const days = { from: Date.UTC(2026, 11, 19), to: Date.UTC(2026, 11, 22, 23) };
  const hours = times.arrivals.map((arrival, index) => {
    const overrides = at(index);
    return overrides ? [weather(nearestHour(arrival), overrides)] : [];
  });
  return { timeline, times, forecast: { days, hours } };
}

describe("rainScale", () => {
  it("draws up to 2 mm at least, else up to the wettest hour", () => {
    const light = rainScale([point({ rain: 0.4 })]);
    expect(light.top).toBe(2);
    expect(light.ticks).toEqual([0, 1, 2]);
    expect(light.y(0)).toBe(GRAPH.rainBottom);
    expect(light.y(2)).toBe(GRAPH.rainTop);
    expect(rainScale([point({ rain: 5 }), point({ rain: 1 })]).top).toBe(5);
  });

  it("rounds the top up so every tick is a clean number", () => {
    const top = (rain: number) => rainScale([point({ rain })]).top;
    expect([2.4, 3.1, 7.3, 12, 27, 140].map(top)).toEqual([3, 4, 8, 15, 30, 200]);
    expect(rainScale([point({ rain: 12 })]).ticks).toEqual([0, 7.5, 15]);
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

describe("rainScale in a panel given", () => {
  it("draws between its edges, on the same rounded top", () => {
    const scale = rainScale([point({ rain: 3.4 })], { top: 26, bottom: 40 });
    expect(scale.top).toBe(4);
    expect(scale.y(0)).toBe(40);
    expect(scale.y(4)).toBe(26);
    expect(scale.y(2)).toBe(33);
  });
});

describe("temperatureScale", () => {
  it("ticks round degrees around the coldest and warmest, at most five", () => {
    const scale = temperatureScale([point({ temperature: 4.2 }), point({ temperature: 11.6 })]);
    expect(scale.ticks).toEqual([4, 6, 8, 10, 12]);
    expect(scale.y(4)).toBe(GRAPH.temperatureBottom);
    expect(scale.y(12)).toBe(GRAPH.temperatureTop);
    const wide = temperatureScale([point({ temperature: -12 }), point({ temperature: 31 })]);
    expect(wide.ticks).toEqual([-20, 0, 20, 40]);
  });

  it("ticks below freezing without a negative zero", () => {
    const scale = temperatureScale([point({ temperature: -3.4 }), point({ temperature: -1 })]);
    expect(scale.ticks).toEqual([-6, -4, -2, 0]);
    expect(Object.is(scale.ticks.at(-1), -0)).toBe(false);
    expect(scale.y(-6)).toBe(GRAPH.temperatureBottom);
    expect(scale.y(0)).toBe(GRAPH.temperatureTop);
  });

  it("spans at least 4 degrees when every stop is as warm", () => {
    const scale = temperatureScale([point({ temperature: 12.6 })]);
    expect(scale.ticks).toEqual([10, 12, 14, 16]);
  });
  it("draws between the edges of a panel given", () => {
    const points = [point({ temperature: 4.2 }), point({ temperature: 11.6 })];
    const scale = temperatureScale(points, { top: 2, bottom: 22 });
    expect(scale.ticks).toEqual(temperatureScale(points).ticks);
    expect(scale.y(4)).toBe(22);
    expect(scale.y(12)).toBe(2);
    expect(scale.y(8)).toBe(12);
  });
});

describe("timeAxis", () => {
  it("runs the whole trip across the plot when driving without stops", () => {
    const { timeline, times } = trip(hourlyStops(10), []);
    const axis = timeAxis(timeline, times);
    expect(axis.stretches).toHaveLength(1);
    expect(axis.stopX(0)).toBe(GRAPH.left);
    expect(axis.stopX(9)).toBe(GRAPH_LAYOUT.right);
  });

  it("squeezes each night to a narrow band, whatever its length", () => {
    // 4 h a day: nights at Town 4 and Town 8, each from 12:00 to 08:00 the next morning.
    const { timeline, times } = trip(hourlyStops(10), [4, 8]);
    const axis = timeAxis(timeline, times);
    expect(axis.stretches.map((stretch) => stretch.last)).toEqual([4, 8, 9]);
    const plot = GRAPH_LAYOUT.right - GRAPH.left;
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
    const plot = GRAPH_LAYOUT.right - GRAPH.left;
    // The band is drawn to a tenth of a unit.
    expect(axis.band * (axis.stretches.length - 1)).toBeCloseTo(plot / 2, -1);
    expect(axis.stopX(30)).toBeCloseTo(GRAPH_LAYOUT.right, 0);
  });
});

describe("graphPoints", () => {
  it("leaves out stops with no forecast at their arrival", () => {
    const stops = hourlyStops(5);
    const { times, forecast } = trip(stops, [], (index) => (index < 3 ? {} : null));
    const points = graphPoints(stops, times.arrivals, forecast.hours, forecast.days, t);
    expect(points.map((each) => each.name)).toEqual(["Zagreb", "Town 1", "Town 2"]);
  });

  it("marks snow from the weather code", () => {
    const stops = hourlyStops(3);
    const { times, forecast } = trip(stops, [], (index) => ({ code: index === 1 ? 73 : 63 }));
    const points = graphPoints(stops, times.arrivals, forecast.hours, forecast.days, t);
    expect(points.map((each) => each.snow)).toEqual([false, true, false]);
  });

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
  });

  it("says when it stays dry", () => {
    expect(graphSummary([point({ rain: 0.01 }), point({ temperature: 6 })], t, ZONE)).toBe(
      "No rain on the way; 6 to 10 °C",
    );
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

  it("says where the forecast ends instead of speaking for the whole way", () => {
    const dry = [point({ rain: 0.01 }), point({ temperature: 6 })];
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
  });

  it("leaves out the wettest stop's hour when every point is the same hour", () => {
    const wet = [point({ rain: 2.4 }), point({ temperature: 6 })];
    expect(graphSummary(wet, t, ZONE, { now: true })).toBe("Wettest: 2.4 mm at Zagreb; 6 to 10 °C");
  });

  it("speaks only for the stops shown when some before the last are left off", () => {
    const dry = [point({ rain: 0.01 }), point({ temperature: 6 })];
    expect(graphSummary(dry, t, ZONE, { unshown: 1 })).toBe(
      "No rain at the stops shown; 6 to 10 °C; 1 stop without a forecast",
    );
    expect(graphSummary(dry, t, ZONE, { until: "Lyon", unshown: 2 })).toBe(
      "No rain at the stops shown; 6 to 10 °C; forecast until Lyon; 2 stops without a forecast",
    );
  });
});

describe("midnightsBetween", () => {
  it("lists the local midnights a drive passes", () => {
    const from = Date.UTC(2026, 11, 19, 20);
    expect(midnightsBetween(from, from + 30 * HOUR_MS)).toEqual([
      Date.UTC(2026, 11, 20),
      Date.UTC(2026, 11, 21),
    ]);
    expect(midnightsBetween(from, from + HOUR_MS)).toEqual([]);
  });
});

describe("routeGraph", () => {
  it("is nothing when no stop has weather", () => {
    const stops = hourlyStops(3);
    const { timeline, times, forecast } = trip(stops, [], () => null);
    expect(routeGraph(stops, timeline, times, forecast, t, ZONE)).toBeNull();
  });

  it("breaks the temperature line at each night and labels the band with its town", () => {
    const stops = hourlyStops(10);
    const { timeline, times, forecast } = trip(stops, [4, 8], (index) => ({
      precipitation: index === 6 ? 1.5 : 0,
      code: index === 6 ? 73 : 0,
      temperature: index,
    }));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.nights.map((night) => night.index)).toEqual([4, 8]);
    expect(graph?.nightLabels.map((label) => label.name)).toEqual(["Town 4", "Town 8"]);
    // Two stretches of several stops each are lines; the last, Lisbon alone, is a dot.
    expect(graph?.temperature.path.match(/M/g)).toHaveLength(2);
    // Zagreb at 0 °C on a 0 to 10 °C scale: the line starts at the panel's foot.
    expect(graph?.temperature.path).toMatch(/^M48 120 L/);
    expect(graph?.temperature.dots).toHaveLength(1);
    // Driving per day: the nights are the day breaks, each next day named after its band.
    expect(graph?.breaks).toEqual([]);
    expect(graph?.days.map((day) => day.label)).toEqual([
      "Sat, Dec 19",
      "Sun, Dec 20",
      "Mon, Dec 21",
    ]);
    // 1.5 mm on a 2 mm scale, centred on Town 6.
    const centre = timeAxis(timeline, times).stopX(6);
    const [bar] = graph?.rain.bars ?? [];
    expect(graph?.rain.bars).toHaveLength(1);
    expect(bar).toMatchObject({ id: "6", snow: true, y: rainScale([point({ rain: 1.5 })]).y(1.5) });
    expect((bar?.x ?? 0) + (bar?.width ?? 0) / 2).toBeCloseTo(centre, 1);
    expect(bar?.height).toBeCloseTo(0.75 * (GRAPH.rainBottom - GRAPH.rainTop), 1);
    expect(graph?.rain.snow).toBe(true);
    expect(graph?.rows).toHaveLength(10);
    expect(graph?.rows[6]).toEqual({
      id: "6",
      name: "Town 6",
      position: "Sun 10:00",
      condition: "Moderate snow",
      temperature: "6°",
      rain: "1.5 mm",
      chance: "5%",
    });
  });

  it("leaves the chance blank in the table where the forecast gives none", () => {
    const stops = hourlyStops(2);
    const { timeline, times, forecast } = trip(stops, [], () => ({
      precipitation: 2.4,
      precipitationProbability: null,
    }));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.rows[0]).toMatchObject({ rain: "2.4 mm", chance: "" });
  });

  it("draws no bar and leaves the rain blank where the forecast gives no amount", () => {
    const stops = hourlyStops(3);
    const { timeline, times, forecast } = trip(stops, [], (index) => ({
      precipitation: index === 1 ? null : 1.5,
    }));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.rain.bars.map((bar) => bar.id)).toEqual(["0", "2"]);
    expect(graph?.rows.map((row) => row.rain)).toEqual(["1.5 mm", "", "1.5 mm"]);
    expect(graph?.summary).toMatch(/^Wettest: 1\.5 mm at Zagreb/);
  });

  it("speaks only for the stops shown when one before the last has no forecast", () => {
    const stops = hourlyStops(3);
    const { timeline, times, forecast } = trip(stops, [], (index) =>
      index === 1 ? null : { precipitation: 0 },
    );
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.rows.map((row) => row.id)).toEqual(["0", "2"]);
    expect(graph?.summary).toBe("No rain at the stops shown; 10 °C; 1 stop without a forecast");
  });

  it("draws a lone stop as a dot at the start, and no bar for rain that rounds to 0 mm", () => {
    const stops = hourlyStops(1);
    const { timeline, times, forecast } = trip(stops, [], () => ({
      precipitation: 0.04,
      code: 73,
    }));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.temperature.path).toBe("");
    expect(graph?.temperature.dots).toEqual([{ x: GRAPH.left, y: expect.any(Number) }]);
    expect(graph?.towns).toEqual([expect.objectContaining({ name: "Zagreb", anchor: "start" })]);
    expect(graph?.rain.bars).toEqual([]);
    expect(graph?.rain.snow).toBe(false);
    expect(graph?.summary).toBe("No rain on the way; 10 °C all the way");
  });

  it("marks midnight when driving without stops", () => {
    const stops = hourlyStops(20);
    const { timeline, times, forecast } = trip(stops, []);
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.nights).toEqual([]);
    // Leaving at 08:00, midnight comes 16 h in.
    const plot = GRAPH_LAYOUT.right - GRAPH.left;
    expect(graph?.breaks).toEqual([expect.closeTo(GRAPH.left + (16 / 19) * plot, 0)]);
    expect(graph?.days.map((day) => day.label)).toEqual(["Sat, Dec 19", "Sun, Dec 20"]);
  });

  it("names a new day starting just after the departure rather than the departure's", () => {
    const stops = hourlyStops(11);
    // Sun 23:30, 10 h without stops: Monday starts half an hour in.
    const departure = Date.UTC(2026, 11, 20, 23, 30);
    const { timeline, times, forecast } = trip(stops, [], () => ({}), departure);
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.breaks).toHaveLength(1);
    expect(graph?.days.map((day) => day.label)).toEqual(["Mon, Dec 21"]);
  });

  it("pulls a day's name left to end at the plot's edge rather than run past it", () => {
    const stops = hourlyStops(13);
    // Sun 12:30, 12 h without stops: Monday starts half an hour before the end.
    const departure = Date.UTC(2026, 11, 20, 12, 30);
    const { timeline, times, forecast } = trip(stops, [], () => ({}), departure);
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    const monday = graph?.days.find((day) => day.label === "Mon, Dec 21");
    const midnight = graph?.breaks[0] ?? 0;
    expect(midnight).toBeGreaterThan(GRAPH_LAYOUT.right - (monday?.width ?? 0));
    expect(monday?.textX).toBe(GRAPH_LAYOUT.right - (monday?.width ?? 0));
    expect(graph?.days.map((day) => day.label)).toEqual(["Sun, Dec 20", "Mon, Dec 21"]);
  });

  it("names each night's band only where the label fits", () => {
    // 0.5 h a day over 30 h: 29 nights, each band just wide enough for its name.
    const stops = hourlyStops(31);
    const { timeline, times, forecast } = trip(stops, everyStopBetween(stops));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.nights).toHaveLength(29);
    expect(graph?.nightLabels).toHaveLength(29);
    // More nights than fit at the font's height across: no names, the table still has them.
    const many = hourlyStops(81);
    const crowded = trip(many, everyStopBetween(many));
    const narrow = routeGraph(many, crowded.timeline, crowded.times, crowded.forecast, t, ZONE);
    expect(narrow?.nights).toHaveLength(79);
    expect(narrow?.nightLabels).toEqual([]);
    expect(narrow?.rows.length).toBeGreaterThan(0);
  });

  it("leaves out a night's name that would overlap the one before", () => {
    // 29 nights as above, but Town 2 is 5 minutes past Town 1: their bands touch.
    const stops = hourlyStops(31).map((stop, index) =>
      index === 2 ? { ...stop, seconds: HOUR + 300 } : stop,
    );
    const { timeline, times, forecast } = trip(stops, everyStopBetween(stops));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.nights.slice(0, 2).map((night) => night.index)).toEqual([1, 2]);
    const names = graph?.nightLabels.map((label) => label.name) ?? [];
    expect(names).toContain("Town 1");
    expect(names).not.toContain("Town 2");
    expect(names).toHaveLength((graph?.nights.length ?? 0) - 1);
  });

  it("says where the forecast ends when later stops are past it", () => {
    const stops = hourlyStops(5);
    const { timeline, times, forecast } = trip(stops, [], (index) => (index < 3 ? {} : null));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.summary).toBe("No rain; 10 °C; forecast until Town 2");
  });

  it("labels the ends first and drops town names that would overlap", () => {
    const stops = hourlyStops(60);
    const { timeline, times, forecast } = trip(stops, []);
    const towns = routeGraph(stops, timeline, times, forecast, t, ZONE)?.towns ?? [];
    expect(towns[0]).toMatchObject({ name: "Zagreb", anchor: "start", position: "08:00" });
    expect(towns.at(-1)).toMatchObject({ name: "Lisbon", anchor: "end" });
    expect(towns.length).toBeLessThan(60);
    const extents = towns.map((town) => {
      const shift = town.anchor === "start" ? 0 : town.anchor === "end" ? 1 : 0.5;
      const from = town.textX - shift * town.width;
      return { from, to: from + town.width };
    });
    for (const [index, extent] of extents.entries()) {
      expect(extent.from).toBeGreaterThanOrEqual(GRAPH.left);
      expect(extent.to).toBeLessThanOrEqual(GRAPH_LAYOUT.right);
      expect(extent.from).toBeGreaterThan(extents[index - 1]?.to ?? -Infinity);
    }
  });
});

describe("a chosen night's own stop", () => {
  it("is labelled and ranked like a town", () => {
    const graphOf = (kind: Stop["kind"], night: number[]) => {
      const stops = hourlyStops(9).map((stop, index) =>
        index === 2 || index === 6 ? { ...stop, kind, name: `Lyon ${index}` } : stop,
      );
      const timeline = dayTimeline(stops, night);
      const times = stopTimes(timeline, DEPARTURE);
      const hours = times.arrivals.map((arrival) => [weather(nearestHour(arrival))]);
      const days = { from: Date.UTC(2026, 11, 19), to: Date.UTC(2026, 11, 22, 23) };
      const graph = routeGraph(stops, timeline, times, { days, hours }, t, ZONE);
      return [graph?.towns.map((town) => town.name), graph?.nightLabels.map((label) => label.name)];
    };
    expect(graphOf("night", [6])).toEqual(graphOf("town", [6]));
    expect(graphOf("night", [6])[0]).toContain("Lyon 2");
    expect(graphOf("night", [6])[1]).toEqual(["Lyon 6"]);
  });
});

describe("kmAxis", () => {
  it("places each stop by its km from the first, across the plot", () => {
    const stops = hourlyStops(5);
    const axis = kmAxis(stops);
    expect(axis.stopX(0)).toBe(GRAPH.left);
    expect(axis.stopX(4)).toBe(GRAPH_LAYOUT.right);
    expect(axis.stopX(1)).toBeCloseTo(GRAPH.left + (GRAPH_LAYOUT.right - GRAPH.left) / 4, 1);
    expect(axis.stretches).toEqual([{ first: 0, last: 4 }]);
  });
});

describe("routeGraphNow", () => {
  const NOW = DEPARTURE;
  const days = { from: Date.UTC(2026, 11, 19), to: Date.UTC(2026, 11, 19, 23) };
  /** Each stop's weather at `NOW` from `at(index)`, or none. */
  const nowForecast = (count: number, at: (index: number) => Partial<TimedWeather> | null) => ({
    days,
    hours: Array.from({ length: count }, (_, index) => {
      const overrides = at(index);
      return overrides ? [weather(NOW, overrides)] : [];
    }),
  });

  it("shows each stop's weather now by km, saying it is not the weather on arrival", () => {
    const stops = hourlyStops(5);
    const forecast = nowForecast(5, (index) => ({
      temperature: index * 2,
      precipitation: index === 2 ? 1.2 : 0,
      code: index === 2 ? 61 : 0,
    }));
    const graph = routeGraphNow(stops, NOW, forecast, t, ZONE);
    expect(graph?.summary).toBe(
      "Weather now, not when you get there: Wettest: 1.2 mm at Town 2; 0 to 8 °C",
    );
    expect(graph?.days.map((day) => day.label)).toEqual(["Now, Sat 08:00"]);
    expect(graph?.nights).toEqual([]);
    expect(graph?.breaks).toEqual([]);
    expect(graph?.positionHeading).toBe("From the start");
    // One unbroken line, the town names along the foot with their km.
    expect(graph?.temperature.path.match(/M/g)).toHaveLength(1);
    expect(graph?.towns[0]).toMatchObject({ name: "Zagreb", position: "0 km", x: GRAPH.left });
    expect(graph?.towns.at(-1)).toMatchObject({ name: "Lisbon", position: "400 km" });
    const [bar] = graph?.rain.bars ?? [];
    expect((bar?.x ?? 0) + (bar?.width ?? 0) / 2).toBeCloseTo(kmAxis(stops).stopX(2), 1);
    expect(graph?.rows[2]).toMatchObject({ name: "Town 2", position: "200 km", rain: "1.2 mm" });
  });

  it("speaks only for the stops with a forecast, and is nothing without any", () => {
    const stops = hourlyStops(4);
    const some = routeGraphNow(
      stops,
      NOW,
      nowForecast(4, (index) => (index === 1 ? null : {})),
      t,
      ZONE,
    );
    expect(some?.summary).toBe(
      "Weather now, not when you get there: No rain at the stops shown; 10 °C; 1 stop without a forecast",
    );
    expect(some?.rows).toHaveLength(3);
    expect(
      routeGraphNow(
        stops,
        NOW,
        nowForecast(4, () => null),
        t,
        ZONE,
      ),
    ).toBeNull();
  });
});
