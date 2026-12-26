import { describe, expect, it } from "vitest";
import type { RouteFerry, RoutePoint, Town } from "@/routing/types";
import { isChosenNight, type PlannedStops, planStops } from "@/trip/days/day-ends";
import { type Stop, tripSamples, viasOnRoute } from "@/trip/stops/stops";
import {
  city,
  countries,
  lookup,
  onMap,
  placeAt,
  polyline,
  road,
  straight,
} from "@/trip/stops/stops.fixture";
import type { City } from "@/weather/types";

// The fixture road runs at 100 km/h: a place `h` hours on is at `100 × h` km.
const KMH = 100;
const km = (hours: number) => hours * KMH;
const town = (name: string, hours: number, population = 5_000, eastKm = 0) =>
  placeAt(name, km(hours), population, eastKm);
const night = (name: string, atKm: number, eastKm = 0, leg = 0) => ({
  place: { id: name, name, country: "Croatia", ...onMap(atKm, eastKm) },
  leg,
});

function plan(
  points: RoutePoint[],
  towns: Town[],
  {
    spacingKm = 100,
    drive = [] as number[],
    nights = [] as ReturnType<typeof night>[],
    via = null as City | null,
    viaKm = undefined as number | undefined,
    to = city("End", points.at(-1)?.km ?? 0),
    ferries = [] as RouteFerry[],
  } = {},
): PlannedStops {
  const samples = tripSamples(points, spacingKm);
  const route = {
    points,
    ...(viaKm === undefined ? {} : { vias: [{ km: viaKm, seconds: viaKm * 36 }] }),
  };
  const planned = planStops(points, samples, lookup(samples, towns, spacingKm), {
    from: city("Start", 0),
    to,
    vias: via ? viasOnRoute(route, [via]) : [],
    countries,
    ferries,
    spacingKm,
    drive,
    nights,
  });
  // Every night ends a day at a stop listed.
  const indexes = [...planned.nights, ...planned.overnights, ...planned.ends.map((e) => e.index)];
  expect(indexes.every((index) => planned.stops[index] !== undefined)).toBe(true);
  return planned;
}

/** The hours driven to each stop a day ends at. */
const nightHours = ({ stops, overnights }: PlannedStops) =>
  overnights.map((index) => (stops[index]?.seconds ?? 0) / 3600);
const nightNames = ({ stops, overnights }: PlannedStops) =>
  overnights.map((index) => stops[index]?.name || stops[index]?.kind);
const names = (stops: Stop[]) => stops.map((stop) => stop.name || stop.kind);
const gaps = (stops: Stop[]) =>
  stops.slice(1).map((stop, index) => stop.km - (stops[index]?.km ?? 0));

describe("planStops by the hours driven each day", () => {
  it("ends a day at the town nearest its hours and spreads the stops evenly before and after", () => {
    // 11 h a day, 150 km spacing, towns at 10 h 10, 10 h 55 and 11 h 40.
    const towns = [
      town("Early", 10 + 10 / 60),
      town("Near", 10 + 55 / 60),
      town("Late", 11 + 40 / 60),
    ];
    const planned = plan(straight(2200), towns, { spacingKm: 150, drive: [11] });
    expect(nightNames(planned)).toEqual(["Near"]);
    const nightAt = planned.overnights[0] ?? 0;
    const dayOne = planned.stops.slice(0, nightAt + 1);
    // round(1,092 / 150) − 1 = 6 stops between, every 1,092 / 7 km.
    expect(dayOne).toHaveLength(8);
    for (const gap of gaps(dayOne)) expect(gap).toBeCloseTo(km(10 + 55 / 60) / 7, 6);
    // Day 2's spacing starts again at the night: 1,108 km to the end in 7 steps.
    const dayTwo = planned.stops.slice(nightAt);
    expect(dayTwo[1]?.km).toBeCloseTo(km(10 + 55 / 60) + (2200 - km(10 + 55 / 60)) / 7, 6);
  });

  it("takes the town nearest the hours, however small, over a bigger one a little off", () => {
    const onTime = town("On time", 11, 1_000);
    const planned = plan(straight(2000), [onTime, town("City", 10 + 40 / 60, 500_000)], {
      drive: [11],
    });
    expect(nightNames(planned)).toEqual(["On time"]);
  });

  it("takes the town nearest the hours from half to one and a half times them, else a km mark", () => {
    const nearest = plan(straight(3000), [town("Six", 6), town("Thirteen", 13)], { drive: [11] });
    expect(nightNames(nearest)[0]).toBe("Thirteen");
    const none = plan(straight(3000), [], { drive: [11] });
    expect(none.stops[none.overnights[0] ?? 0]).toMatchObject({
      kind: "mark",
      km: 1100,
      seconds: 11 * 3600,
    });
  });

  it("never takes a town before half the hours, or past one and a half times them", () => {
    expect(nightNames(plan(straight(2000), [town("Early", 4.95)], { drive: [11] }))).toEqual([
      "mark",
    ]);
    expect(nightNames(plan(straight(1800), [town("Half", 6.05)], { drive: [11] }))).toEqual([
      "Half",
    ]);
    expect(nightNames(plan(straight(2000), [town("Late", 17.6)], { drive: [11] }))[0]).toBe("mark");
    // Under 2 h a day, the last hour counts: 40 min into a 1.5 h day.
    const short = plan(straight(300), [town("Soon", 40 / 60)], { spacingKm: 25, drive: [1.5] });
    expect(nightNames(short)[0]).toBe("Soon");
  });

  it("drives on to the end only within the day's hours and 10%", () => {
    expect(plan(straight(1200), [], { drive: [11] }).overnights).toEqual([]);
    // 8 h a day, the end at 9 h: past 8.8 h, so a night at the hours splits the day.
    expect(nightNames(plan(straight(900), [], { drive: [8] }))).toEqual(["mark"]);
    // The end at 9 h 24 is nearer the hours than a town at 6 h 30, but past 8.8 h.
    expect(nightNames(plan(straight(940), [town("Early", 6.5)], { drive: [8] }))).toEqual([
      "Early",
    ]);
    // 2 h a day: the end at 2 h 25 is the nearest town to the hours, but past 2.2 h.
    const end = city("End", km(2 + 25 / 60));
    const near = plan(straight(km(2 + 25 / 60)), [town("End", 2 + 25 / 60, 50_000)], {
      spacingKm: 25,
      drive: [2],
      to: end,
    });
    expect(nightHours(near)).toEqual([2]);
    expect(nightNames(near)).toEqual(["mark"]);
  });

  it("never ends a day at a town within 10 km of the start or the end", () => {
    // 8 h a day, the end at 8 h 54, a town 5 km before it: a night at the hours, as without it.
    const short = plan(straight(890), [placeAt("Suburb", 885, 5_000)], { drive: [8] });
    expect(nightNames(short)).toEqual(["mark"]);
    expect(nightHours(short)).toEqual([8]);
    // 1 h a day, a town 3 km out: the first night is at the hours, not 2 min on.
    const first = plan(straight(300), [placeAt("Suburb", 3, 5_000)], { spacingKm: 25, drive: [1] });
    expect(nightHours(first)[0]).toBe(1);
  });

  it("ends a day at the quay rather than on a ferry, and one starting there where it lands", () => {
    // 1 h of road, a 60 km ferry at 20 km/h for 3 h, then the road again.
    const seconds = (at: number) =>
      at <= 100 ? at * 36 : at <= 160 ? 3600 + (at - 100) * 180 : 14_400 + (at - 160) * 36;
    const ferry = straight(400).map((point) => ({ ...point, seconds: seconds(point.km) }));
    const { stops, overnights } = plan(ferry, [], {
      drive: [2],
      ferries: [{ fromKm: 100, toKm: 160 }],
    });
    expect(overnights.map((index) => stops[index]?.km)).toEqual([100, 160, 360]);
    // Unmarked, the same slow stretch is a road, and a day ends on it.
    const road = plan(ferry, [], { drive: [2] });
    expect(road.overnights.map((index) => road.stops[index]?.km)).toEqual([120, 160, 360]);
  });

  it("ends no day at a town placed on a crossing, as the night would be on board", () => {
    // As above, with a town on an island beside the crossing at 2 h, where the hours end.
    const seconds = (at: number) =>
      at <= 100 ? at * 36 : at <= 160 ? 3600 + (at - 100) * 180 : 14_400 + (at - 160) * 36;
    const ferry = straight(400).map((point) => ({ ...point, seconds: seconds(point.km) }));
    const island = placeAt("Island", 120, 50_000);
    const { stops, overnights } = plan(ferry, [island], {
      drive: [2],
      ferries: [{ fromKm: 100, toKm: 160 }],
    });
    expect(overnights.map((index) => stops[index]?.km)).toEqual([100, 160, 360]);
    // On a road there, it is the night.
    const road = plan(ferry, [island], { drive: [2] });
    expect(nightNames(road)[0]).toBe("Island");
  });

  it("boards a ferry within a few km of the day's start rather than stop at its quay", () => {
    // From a port 5 km from its quay: a 900 km ferry for 20 h, then 3 h of road.
    const seconds = (at: number) =>
      at <= 5 ? at * 36 : at <= 905 ? 180 + (at - 5) * 80 : 72_180 + (at - 905) * 36;
    const port = straight(1205).map((point) => ({ ...point, seconds: seconds(point.km) }));
    const ferries = [{ fromKm: 5, toKm: 905 }];
    const fromPort = plan(port, [], { drive: [8], ferries });
    expect(fromPort.overnights.map((index) => fromPort.stops[index]?.km)).toEqual([905]);
  });

  it("boards a ferry a few km past the night before rather than stop at its quay", () => {
    // 3 h to the quay, a 200 km ferry for 10 h, then 4 h of road; a night 5 km before the quay.
    const seconds = (at: number) =>
      at <= 300 ? at * 36 : at <= 500 ? 10_800 + (at - 300) * 180 : 46_800 + (at - 500) * 36;
    const route = straight(900).map((point) => ({ ...point, seconds: seconds(point.km) }));
    const { stops, overnights } = plan(route, [], {
      drive: [8],
      ferries: [{ fromKm: 300, toKm: 500 }],
      nights: [night("Quayside", 295)],
    });
    expect(overnights.map((index) => stops[index]?.km)).toEqual([295, 500]);
  });

  it("drives on to the end rather than stop at a mark within a few km of it", () => {
    // 1 h a day, the end at 1 h 07 on a 50 km/h road: 6 km past the hours' mark.
    const slow = straight(56).map((point) => ({ ...point, seconds: point.km * 72 }));
    expect(plan(slow, [], { drive: [1] }).overnights).toEqual([]);
    // At 100 km/h, the end at 1 h 07 is 12 km past it: a day of its own.
    expect(nightHours(plan(straight(112), [], { drive: [1] }))).toEqual([1]);
  });

  it("ends a day at a chosen night within a day's most driving, however far past its hours", () => {
    const halfHourly = Array.from({ length: 49 }, (_, index) =>
      town(`T${index + 1}`, (index + 1) / 2, 5_000, 1),
    );
    const byHours = plan(straight(2500), halfHourly, { spacingKm: 25, drive: [8] });
    expect(nightHours(byHours)).toEqual([8, 16, 24]);
    const chosen = plan(straight(2500), halfHourly, {
      spacingKm: 25,
      drive: [8],
      nights: [night("T24", km(12), 1)],
    });
    expect(nightHours(chosen)).toEqual([12, 20]);
    expect(chosen.stops[chosen.nights[0] ?? 0]).toMatchObject({ kind: "town", name: "T24" });
    // Beyond 16 h: the hours split the days before it, never past it.
    const far = plan(straight(2500), halfHourly, {
      spacingKm: 25,
      drive: [8],
      nights: [night("T40", km(20), 1)],
    });
    expect(nightHours(far)).toEqual([8, 20]);
  });

  it("ends a day at a chosen night past 16 h before the end, though the end is within the hours", () => {
    // 16 h a day: the end at 17 h is within 17.6 h, but the night at 16 h 30 comes first.
    const planned = plan(straight(1700), [], {
      drive: [16],
      nights: [night("Stay", km(16.5), 3)],
    });
    expect(nightNames(planned)).toEqual(["Stay"]);
    expect(planned.ends).toEqual([{ night: expect.anything(), index: planned.overnights[0] }]);
  });

  it("ends the day as the chosen night when the hours' night is its town", () => {
    // 16 h a day, the night's town at 16 h 20, past a day's most driving.
    const planned = plan(straight(2000), [town("Stay", 16 + 20 / 60)], {
      drive: [16],
      nights: [night("Stay", km(16 + 20 / 60))],
    });
    expect(nightNames(planned)).toEqual(["Stay"]);
    expect(planned.nights).toEqual(planned.overnights);
    expect(planned.ends.map(({ index }) => index)).toEqual(planned.overnights);
  });

  it("never runs a day past a chosen night, out of a day's reach, to a town after it", () => {
    // 11 h a day, no town near 11 h: the chosen night at 16 h 10 ends day 1, not the town at
    // 16 h 20 nor a mark.
    const planned = plan(straight(2500), [town("After", 16 + 20 / 60)], {
      drive: [11],
      nights: [night("Stay", km(16 + 10 / 60), 3)],
    });
    expect(nightNames(planned)[0]).toBe("Stay");
    // Out of the hours' reach (past 16.5 h), a km mark at the hours ends day 1 instead.
    const far = plan(straight(2500), [town("After", 17 + 10 / 60)], {
      drive: [11],
      nights: [night("Stay", km(17), 3)],
    });
    expect(far.stops[far.overnights[0] ?? 0]).toMatchObject({ kind: "mark", km: 1100 });
    expect(nightNames(far)).toEqual(["mark", "Stay"]);
  });

  it("ends a day at a chosen night out of a day's reach, not at a town level with it", () => {
    // 12 h a day, the chosen night at 17 h 3 km off the road, a town on the road beside it: the
    // night ends day 1, so it keeps its place among the stops.
    const planned = plan(straight(2500), [town("Beside", 17)], {
      drive: [12],
      nights: [night("Stay", km(17), 3)],
    });
    expect(nightNames(planned)[0]).toBe("Stay");
    expect(planned.ends.map(({ index }) => index)).toEqual([planned.overnights[0]]);
  });

  it("counts each day's own hours, the last repeating, across the chosen nights", () => {
    const planned = plan(straight(2450), [], {
      drive: [8, 2, 6],
      nights: [night("Stay", km(4), 3)],
    });
    expect(nightHours(planned)).toEqual([4, 6, 12, 18]);
  });

  it("splits the days at the chosen nights alone without hours, and keeps one day without either", () => {
    const planned = plan(straight(2500), [], {
      nights: [night("A", km(5), 3), night("B", km(15), 3), night("B", km(15), 3)],
    });
    expect(nightHours(planned)).toEqual([5, 15]);
    expect(planned.nights).toEqual(planned.overnights);
    expect(plan(straight(2500), []).overnights).toEqual([]);
  });

  it("spends the hours' night at the stop on the way when no town is nearer", () => {
    const planned = plan(straight(2000), [town("Far", 9)], {
      drive: [11],
      via: city("Via", km(11.2)),
    });
    expect(planned.stops[planned.overnights[0] ?? 0]).toMatchObject({ kind: "via", name: "Via" });
  });

  it("restarts the spacing at the stop on the way without ending a day there", () => {
    const planned = plan(straight(1000), [], { via: city("Via", 430) });
    expect(planned.overnights).toEqual([]);
    const at = planned.stops.findIndex((stop) => stop.kind === "via");
    // 430 km in 4 even steps (round(4.3) − 1 = 3 stops), then 570 km in 6 (5 stops).
    expect(gaps(planned.stops.slice(0, at + 1))).toEqual(Array(4).fill(107.5));
    for (const gap of gaps(planned.stops.slice(at))) expect(gap).toBeCloseTo(95, 6);
  });

  it("makes every stop on the way a fixed point, a night at the second ending its day there", () => {
    const points = straight(1000);
    const samples = tripSamples(points, 100);
    const planned = planStops(points, samples, lookup(samples, [], 100), {
      from: city("Start", 0),
      to: city("End", 1000),
      vias: viasOnRoute({ points }, [city("First", 330), city("Second", 640)]),
      countries,
      ferries: [],
      spacingKm: 100,
      drive: [],
      nights: [night("Second", 640)],
    });
    const vias = planned.stops.filter((stop) => stop.kind === "via");
    expect(vias.map((stop) => [stop.id, stop.name, stop.km])).toEqual([
      ["via-0", "First", 330],
      ["via-1", "Second", 640],
    ]);
    expect(planned.stops[planned.nights[0] ?? 0]?.id).toBe("via-1");
    const kms = planned.stops.map((stop) => stop.km);
    expect(kms).toEqual(kms.toSorted((a, b) => a - b));
    // Spaced evenly between each two fixed points: 330 km in 3 steps, then 310 in 3, 360 in 4.
    expect(gaps(planned.stops).map(Math.round)).toEqual([
      110, 110, 110, 103, 103, 103, 90, 90, 90, 90,
    ]);
  });

  it("ends a day at the pass of a stop on the way passed twice that the night was chosen on", () => {
    // A loop crossing its way out at Twice (km 50 and 250), without turning back.
    const points = polyline([
      [0, 0],
      [100, 0],
      [100, 50],
      [50, 50],
      [50, -50],
    ]);
    const samples = tripSamples(points, 100);
    const twice = { ...city("Twice", 0), ...onMap(50) };
    const across = { ...city("Across", 0), ...onMap(75, 50) };
    const vias = viasOnRoute({ points }, [twice, across, twice]);
    expect(vias.map((via) => [Math.round(via.at.km), via.turnsBack])).toEqual([
      [50, false],
      [175, false],
      [250, false],
    ]);
    const nightAt = (leg: number) => {
      const planned = planStops(points, samples, lookup(samples, [], 100), {
        from: city("Start", 0),
        to: { ...city("End", 0), ...onMap(50, -50) },
        vias,
        countries,
        ferries: [],
        spacingKm: 100,
        drive: [],
        nights: [night("Twice", 50, 0, leg)],
      });
      return planned.stops[planned.nights[0] ?? 0]?.id;
    };
    expect(nightAt(0)).toBe("via-0");
    expect(nightAt(2)).toBe("via-2");
  });

  it("never lists a day's night town again beside it", () => {
    // Towns every 10 km: the night's town is in reach of both stretches' windows.
    const towns = Array.from({ length: 199 }, (_, index) =>
      town(`T${index + 1}`, (index + 1) / 10),
    );
    const planned = plan(straight(2000), towns, { drive: [8] });
    const ids = planned.stops.map((stop) => stop.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const gap of gaps(planned.stops)) expect(gap).toBeGreaterThan(0);
  });

  describe("on a route that turns back at its stop on the way", () => {
    // North 400 km to the stop, then back south on the same road.
    const points = Array.from({ length: 801 }, (_, at) => road(at, Math.min(at, 800 - at)));
    const turning = { via: city("Turn", 400), viaKm: 400, to: city("Start", 0) };

    it("lists a town on each way, a night there on the way out keeping the way back's", () => {
      const planned = plan(points, [placeAt("Halfway", 200, 5_000, 1)], { ...turning, drive: [2] });
      expect(nightNames(planned)[0]).toBe("Halfway");
      expect(names(planned.stops).filter((name) => name === "Halfway")).toHaveLength(2);
    });

    it("ends the day at the pass the night was chosen on", () => {
      const towns = [placeAt("Aville", 200, 5_000, 1)];
      const out = plan(points, towns, { ...turning, nights: [night("Aville", 200, 1)] });
      expect(out.stops[out.nights[0] ?? 0]?.km).toBeCloseTo(200, 0);
      const back = plan(points, towns, { ...turning, nights: [night("Aville", 200, 1, 1)] });
      expect(back.stops[back.nights[0] ?? 0]?.km).toBeCloseTo(600, 0);
      expect(back.stops[back.nights[0] ?? 0]?.kind).toBe("town");
    });
  });
});

describe("planStops with chosen nights", () => {
  const towns = [placeAt("Aville", 100, 5_000), placeAt("Beetown", 200, 5_000)];
  const planned = (nights: ReturnType<typeof night>[]) => plan(straight(300), towns, { nights });

  it("ends a day at the town a night was chosen from, by its coordinates as stored", () => {
    const stored = (value: number) => Math.round(value * 100_000) / 100_000;
    const aville = night("Aville", 100);
    aville.place.latitude = stored(aville.place.latitude);
    const { stops, nights, ends, setAside, overnights } = planned([aville]);
    expect(names(stops)).toEqual(["Start", "Aville", "Beetown", "End"]);
    expect({ nights, ends, setAside, overnights }).toEqual({
      nights: [1],
      ends: [{ night: aville, index: 1 }],
      setAside: [],
      overnights: [1],
    });
  });

  it("takes a namesake within 5 km for a place found by search, not another place there", () => {
    expect(planned([night("Aville", 101, 0.5)]).nights).toEqual([1]);
    const other = planned([night("Ceeburg", 101, 0.5)]);
    expect(names(other.stops)).toEqual(["Start", "Ceeburg", "Beetown", "End"]);
    expect(other.nights).toEqual([1]);
  });

  it("lists a night no town stands for as its own stop where it lies on the route", () => {
    const { stops, nights } = planned([night("Late", 250, 3), night("Early", 50, 3)]);
    // The stops between spread evenly again: one, at 150, between the two nights.
    expect(names(stops)).toEqual(["Start", "Early", "mark", "Late", "End"]);
    expect(nights).toEqual([1, 3]);
    expect(stops[1]).toMatchObject({ kind: "night", countryCode: "SI", seconds: 50 * 36 });
    expect(stops[1]?.km).toBeCloseTo(50);
    expect(stops[1]?.id).toBe(`night-${onMap(50, 3).latitude}-${onMap(50, 3).longitude}`);
    const climbing = straight(300).map((point) => ({ ...point, altitude: 100 + point.km }));
    const [, early] = plan(climbing, towns, { nights: [night("Early", 50, 3)] }).stops;
    // Where the night meets the road, as its weather is driven through there.
    expect(early).toMatchObject({ kind: "night", altitude: 150 });
  });

  it("ends a day at a place chosen twice only once", () => {
    const twice = planned([night("Mid", 150, 1), night("Mid", 150, 1)]);
    expect(twice.nights).toEqual([2]);
    expect(twice.ends.map(({ index }) => index)).toEqual([2, 2]);
    expect(names(twice.stops)).toEqual(["Start", "Aville", "Mid", "Beetown", "End"]);
  });

  it("ends one day at two nights meeting the route at one point, at the first's stop", () => {
    const west = night("West", 150, -3);
    const east = night("East", 150, 3);
    const { stops, nights, ends, overnights } = planned([west, east]);
    expect(names(stops)).toEqual(["Start", "Aville", "West", "Beetown", "End"]);
    expect({ nights, overnights }).toEqual({ nights: [2], overnights: [2] });
    expect(ends).toEqual([
      { night: west, index: 2 },
      { night: east, index: 2 },
    ]);
  });

  it("sets aside a night off the route or within 10 km of its ends", () => {
    const { stops, nights, setAside } = planned([
      night("Ravenna", 150, 40),
      night("Suburb", 5),
      night("Outskirts", 292),
      night("Fine", 280),
    ]);
    expect(setAside.map((aside) => [aside.night.place.name, aside.reason])).toEqual([
      ["Ravenna", "offRoute"],
      ["Suburb", "atStart"],
      ["Outskirts", "atEnd"],
    ]);
    expect(setAside[0]?.offRoadKm).toBeCloseTo(40, 0);
    expect(stops[nights[0] ?? 0]?.name).toBe("Fine");
    expect(nights).toHaveLength(1);
  });

  it("knows a place found by search for a night already chosen, by its stop or where set aside", () => {
    const chosen = planned([night("Aville", 100), night("Ravenna", 150, 40)]);
    // Found by search: a little off the town list's coordinates.
    expect(isChosenNight(chosen, night("Aville", 101, 0.5).place)).toBe(true);
    expect(isChosenNight(chosen, night("Ravenna", 150, 40).place)).toBe(true);
    expect(isChosenNight(chosen, night("Beetown", 200).place)).toBe(false);
    expect(isChosenNight(chosen, night("Ceeburg", 101, 0.5).place)).toBe(false);
  });

  it("ends a day at the stop on the way for a night stored there or at its namesake", () => {
    const via = city("Via", 150);
    for (const stay of [night("Via", 150), night("Via", 151, 1)]) {
      const withVia = plan(straight(300), towns, { via, nights: [stay] });
      expect(withVia.stops.filter((stop) => stop.kind === "night")).toEqual([]);
      expect(withVia.stops[withVia.nights[0] ?? 0]?.kind).toBe("via");
      expect(withVia.overnights).toEqual(withVia.nights);
      expect(isChosenNight(withVia, stay.place)).toBe(true);
    }
  });
});
