import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import { dayTimeline, stopTimes } from "@/trip/days/timeline";
import {
  CHAR_WIDTH,
  FULL_FRAME,
  GRAPH_LAYOUT,
  type GraphPoint,
  graphLayout,
  graphPoints,
  graphSummary,
  graphWidth,
  kmAxis,
  MIN_GRAPH_WIDTH,
  rainScale,
  routeGraph,
  routeGraphNow,
  temperatureScale,
  timeAxis,
} from "@/trip/graph/route-graph.helpers";
import type { Stop } from "@/trip/stops/stops";
import { everyStopBetween, hourlyStops } from "@/trip/stops/stops.fixture";
import { rainText } from "@/weather/describe";
import type { Highlight } from "@/weather/highlights";
import { hourWeather } from "@/weather/hour-weather.fixture";
import { nearestHour } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

const NO_PANEL = { titleY: 0, top: 0, bottom: 0 };
const RAIN = GRAPH_LAYOUT.rain ?? NO_PANEL;
const TEMPERATURE = GRAPH_LAYOUT.temperature ?? NO_PANEL;

const t = createTranslator({ locale: "en", messages });
const ZONE = "UTC";
const HOUR = 3600;
const HOUR_MS = HOUR * 1000;
// Sat 19 Dec 2026, 08:00 UTC.
const DEPARTURE = Date.UTC(2026, 11, 19, 8);

beforeEach(() => vi.stubEnv("TZ", ZONE));
afterEach(() => vi.unstubAllEnvs());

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
    return overrides ? [hourWeather(nearestHour(arrival), overrides)] : [];
  });
  return { timeline, times, forecast: { days, hours } };
}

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
    // The road just past the night at Town 4, and Town 6 told by its own clock, an hour ahead.
    const road = [0, 4.5, 9].map((hours) => ({
      latitude: 0,
      longitude: 0,
      km: hours * 100,
      seconds: hours * 3600,
      altitude: 100 * hours,
    }));
    const zones = Array.from({ length: 10 }, (_, index) =>
      index === 6 ? "Europe/Zagreb" : undefined,
    );
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE, road, zones);
    expect(graph?.nights.map((night) => night.index)).toEqual([4, 8]);
    const [band] = graph?.nights ?? [];
    const pastNight = Number(graph?.altitude?.line.split(" L")[1]?.split(" ")[0]);
    const axis = timeAxis(timeline, times);
    expect(pastNight).toBeGreaterThan((band?.x ?? 0) + (band?.width ?? 0));
    expect(pastNight).toBeLessThan(axis.stopX(5));
    expect(graph?.nightLabels.map((label) => label.name)).toEqual(["Town 4", "Town 8"]);
    // Two stretches of several stops each are lines; the last, Lisbon alone, is a dot.
    expect(graph?.temperature?.path.match(/M/g)).toHaveLength(2);
    // Zagreb at 0 °C on a 0 to 10 °C scale: the line starts at the panel's foot.
    expect(graph?.temperature?.path).toMatch(/^M48 120 L/);
    expect(graph?.temperature?.dots).toHaveLength(1);
    // Driving per day: the nights are the day breaks, each next day named after its band.
    expect(graph?.breaks).toEqual([]);
    expect(graph?.days.map((day) => day.label)).toEqual([
      "Sat, Dec 19",
      "Sun, Dec 20",
      "Mon, Dec 21",
    ]);
    // 1.5 mm on a 2 mm scale, centred on Town 6.
    const centre = timeAxis(timeline, times).stopX(6);
    const [bar] = graph?.rain?.bars ?? [];
    expect(graph?.rain?.bars).toHaveLength(1);
    expect(bar).toMatchObject({ id: "6", snow: true, y: rainScale([point({ rain: 1.5 })]).y(1.5) });
    expect((bar?.x ?? 0) + (bar?.width ?? 0) / 2).toBeCloseTo(centre, 1);
    expect(bar?.height).toBeCloseTo(0.75 * (RAIN.bottom - RAIN.top), 1);
    expect(graph?.rain?.snow).toBe(true);
    expect(graph?.rows).toHaveLength(10);
    expect(graph?.rows[6]).toEqual({
      id: "6",
      name: "Town 6",
      position: "Sun 11:00",
      condition: "Moderate snow",
      temperature: "6°",
      rain: "1.5 mm",
      chance: "5%",
    });
  });

  it("draws no bar and leaves the table blank where the forecast gives no amount or chance", () => {
    const stops = hourlyStops(3);
    const { timeline, times, forecast } = trip(stops, [], (index) => ({
      precipitation: index === 1 ? null : 1.5,
      precipitationProbability: index === 2 ? null : 5,
    }));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.rain?.bars.map((bar) => bar.id)).toEqual(["0", "2"]);
    expect(graph?.rows.map((row) => row.rain)).toEqual(["1.5 mm", "", "1.5 mm"]);
    expect(graph?.rows.map((row) => row.chance)).toEqual(["5%", "5%", ""]);
    expect(graph?.summary).toMatch(/^Wettest: 1\.5 mm at Zagreb/);
  });

  it("speaks only for the stops shown, and says where the forecast ends before the last", () => {
    const stops = hourlyStops(3);
    const { timeline, times, forecast } = trip(stops, [], (index) =>
      index === 1 ? null : { precipitation: 0 },
    );
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.rows.map((row) => row.id)).toEqual(["0", "2"]);
    expect(graph?.summary).toBe("No rain at the stops shown; 10 °C; 1 stop without a forecast");
    const longer = hourlyStops(5);
    const past = trip(longer, [], (index) => (index < 3 ? {} : null));
    expect(routeGraph(longer, past.timeline, past.times, past.forecast, t, ZONE)?.summary).toBe(
      "No rain; 10 °C; forecast until Town 2",
    );
  });

  it("draws a lone stop as a dot at the start, and no bar for rain that rounds to 0 mm", () => {
    const stops = hourlyStops(1);
    const { timeline, times, forecast } = trip(stops, [], () => ({
      precipitation: 0.04,
      code: 73,
    }));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.temperature?.path).toBe("");
    expect(graph?.temperature?.dots).toEqual([{ x: GRAPH_LAYOUT.left, y: expect.any(Number) }]);
    expect(graph?.towns).toEqual([expect.objectContaining({ name: "Zagreb", anchor: "start" })]);
    expect(graph?.rain?.bars).toEqual([]);
    expect(graph?.rain?.snow).toBe(false);
    expect(graph?.summary).toBe("No rain on the way; 10 °C all the way");
  });

  it("marks midnight when driving without stops", () => {
    const stops = hourlyStops(20);
    const { timeline, times, forecast } = trip(stops, []);
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE);
    expect(graph?.nights).toEqual([]);
    // Leaving at 08:00, midnight comes 16 h in.
    const plot = GRAPH_LAYOUT.right - GRAPH_LAYOUT.left;
    expect(graph?.breaks).toEqual([expect.closeTo(GRAPH_LAYOUT.left + (16 / 19) * plot, 0)]);
    expect(graph?.days.map((day) => day.label)).toEqual(["Sat, Dec 19", "Sun, Dec 20"]);
  });

  it("names a day starting just in rather than the departure's, kept inside the plot", () => {
    const short = hourlyStops(11);
    // Sun 23:30, 10 h without stops: Monday starts half an hour in.
    const late = trip(short, [], () => ({}), Date.UTC(2026, 11, 20, 23, 30));
    const overnight = routeGraph(short, late.timeline, late.times, late.forecast, t, ZONE);
    expect(overnight?.breaks).toHaveLength(1);
    expect(overnight?.days.map((day) => day.label)).toEqual(["Mon, Dec 21"]);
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

  it("names each night's band only where the label fits, clear of the one before", () => {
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
    // Town 2 5 minutes past Town 1: their bands touch, so the later name is left out.
    const touching = stops.map((stop, index) =>
      index === 2 ? { ...stop, seconds: HOUR + 300 } : stop,
    );
    const close = trip(touching, everyStopBetween(touching));
    const overlap = routeGraph(touching, close.timeline, close.times, close.forecast, t, ZONE);
    expect(overlap?.nights.slice(0, 2).map((night) => night.index)).toEqual([1, 2]);
    const names = overlap?.nightLabels.map((label) => label.name) ?? [];
    expect(names).toContain("Town 1");
    expect(names).not.toContain("Town 2");
    expect(names).toHaveLength((overlap?.nights.length ?? 0) - 1);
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
      expect(extent.from).toBeGreaterThanOrEqual(GRAPH_LAYOUT.left);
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
      const hours = times.arrivals.map((arrival) => [hourWeather(nearestHour(arrival))]);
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
    expect(axis.stopX(0)).toBe(GRAPH_LAYOUT.left);
    expect(axis.stopX(4)).toBe(GRAPH_LAYOUT.right);
    expect(axis.stopX(1)).toBeCloseTo(
      GRAPH_LAYOUT.left + (GRAPH_LAYOUT.right - GRAPH_LAYOUT.left) / 4,
      1,
    );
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
      return overrides ? [hourWeather(NOW, overrides)] : [];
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
    expect(graph?.temperature?.path.match(/M/g)).toHaveLength(1);
    expect(graph?.towns[0]).toMatchObject({
      name: "Zagreb",
      position: "0 km",
      x: GRAPH_LAYOUT.left,
    });
    expect(graph?.towns.at(-1)).toMatchObject({ name: "Lisbon", position: "400 km" });
    const [bar] = graph?.rain?.bars ?? [];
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

describe("watched runs", () => {
  it("bands each run of stops in weather ticked, naming the kinds met, none with nothing ticked", () => {
    const stops = hourlyStops(10);
    const { timeline, times, forecast } = trip(stops, [], (index) => ({
      precipitation: index >= 2 && index <= 4 ? 1.5 : 0,
      code: index >= 2 && index <= 4 ? 61 : 0,
      temperature: 10,
    }));
    const draw = (ticked: Highlight[]) =>
      routeGraph(stops, timeline, times, forecast, t, ZONE, [], [], FULL_FRAME, ticked);
    expect(draw([])?.watched).toEqual([]);
    const [run, ...more] = draw(["rain", "fog"])?.watched ?? [];
    expect(more).toEqual([]);
    expect(run?.kinds).toEqual(["rain"]);
    // Over Town 2 to Town 4, of the 10 stops evenly spread across the plot.
    const axis = timeAxis(timeline, times);
    const middle = (((run?.left ?? 0) + (run?.width ?? 0) / 2) / 100) * GRAPH_LAYOUT.width;
    expect(middle).toBeCloseTo(axis.stopX(3), 0);
  });
});

describe("watched runs across a night", () => {
  it("ends a run at the night, the next opening with the night's stop's weather on leaving", () => {
    const stops = hourlyStops(8);
    const rainy = (index: number) => index >= 3 && index <= 5;
    const { timeline, times, forecast } = trip(stops, [4], (index) => ({
      precipitation: rainy(index) ? 1.5 : 0,
      code: rainy(index) ? 61 : 0,
    }));
    // Rain on arrival at the night's town, fog by the morning.
    const leaves = times.leaves[4] ?? 0;
    forecast.hours[4]?.push(hourWeather(nearestHour(leaves), { code: 45 }));
    const graph = routeGraph(stops, timeline, times, forecast, t, ZONE, [], [], FULL_FRAME, [
      "rain",
      "fog",
    ]);
    const [evening, morning, ...more] = graph?.watched ?? [];
    expect(more).toEqual([]);
    expect(evening).toMatchObject({ id: "3", kinds: ["rain"] });
    expect(morning).toMatchObject({ id: "4-morning", kinds: ["rain", "fog"] });
    expect(morning?.left ?? 0).toBeGreaterThan((evening?.left ?? 0) + (evening?.width ?? 0));
    // Altitude asked for, but no heights in: no empty panel kept for it.
    expect(graph?.frame.altitude).toBeNull();
  });
});

describe("graphLayout", () => {
  it("stacks the panels shown in order, the towns under the last, across the width given", () => {
    const layout = graphLayout({ width: 1200, panels: ["altitude", "rain"] });
    expect(layout.temperature).toBeNull();
    expect(layout.rain?.top).toBe(GRAPH_LAYOUT.temperature?.top);
    expect(layout.altitude?.top).toBeGreaterThan(layout.rain?.bottom ?? 0);
    expect(layout.town.tickFrom).toBe(layout.altitude?.bottom);
    expect(layout.bandY + layout.bandHeight).toBe(layout.altitude?.bottom);
    expect(layout.right).toBe(1188);
    expect(graphWidth(1200, 16)).toBe(1000);
    expect(graphWidth(1200, 32)).toBe(MIN_GRAPH_WIDTH);
    expect(graphWidth(300, 16)).toBe(MIN_GRAPH_WIDTH);
  });
});
