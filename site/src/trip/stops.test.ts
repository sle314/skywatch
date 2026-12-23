import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import { EARTH_RADIUS_KM, projectOnRoute, radians } from "@/routing/geometry";
import { townsNear } from "@/routing/town-size";
import type { Route, RoutePoint, Town } from "@/routing/types";
import {
  buildStops,
  countryAt,
  hoursByStop,
  isChosenNight,
  placedTowns,
  type Stop,
  sampleStepKm,
  spacedStops,
  stopsWithin,
  townRadiusKm,
  tripSamples,
  tripSpan,
  viaOnRoute,
  weatherAt,
  withNights,
} from "@/trip/stops";
import type { City, TimedWeather } from "@/weather/types";

const from = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
const to = { id: "l", name: "Ljubljana", country: "Slovenia", latitude: 46.05, longitude: 14.51 };
const countries = [
  { code: "HR", fromKm: 0 },
  { code: "SI", fromKm: 40 },
];

const sample = (km: number): RoutePoint => ({
  latitude: 45.9,
  longitude: 15.98 - km / 100,
  km,
  seconds: km * 40,
});

describe("townRadiusKm", () => {
  it("is half the spacing, at most 15 km", () => {
    expect(townRadiusKm(25)).toBe(12.5);
    expect(townRadiusKm(200)).toBe(15);
  });
});

describe("countryAt", () => {
  it("finds the country the route is in", () => {
    expect(countryAt(countries, 10)).toBe("HR");
    expect(countryAt(countries, 40)).toBe("SI");
    expect(countryAt([], 10)).toBe("");
  });
});

// A straight road due north, so km along it are km on the map.
const KM_PER_DEGREE = (EARTH_RADIUS_KM * Math.PI) / 180;
const onMap = (km: number, eastKm = 0) => {
  const latitude = 45 + km / KM_PER_DEGREE;
  return { latitude, longitude: 15 + eastKm / (KM_PER_DEGREE * Math.cos(radians(latitude))) };
};
const road = (km: number, at = km): RoutePoint => ({ ...onMap(at), km, seconds: km * 36 });
const straight = (lengthKm: number) => Array.from({ length: lengthKm + 1 }, (_, km) => road(km));
const city = (name: string, km: number) => ({ id: name, name, country: "", ...onMap(km) });
const placeAt = (name: string, km: number, population: number, eastKm = 0): Town => ({
  id: name,
  name,
  kind: population >= 100_000 ? "city" : "town",
  population,
  ...onMap(km, eastKm),
});

/** What a place finder answers for each sample between the ends. */
const lookup = (samples: RoutePoint[], towns: Town[], spacingKm: number): Town[][] =>
  samples.slice(1, -1).map((sample) => townsNear(sample, towns, townRadiusKm(spacingKm)));

function stopsAlong(
  points: RoutePoint[],
  towns: Town[],
  { spacingKm = 100, via = null as City | null, to = city("End", points.at(-1)?.km ?? 0) } = {},
) {
  const samples = tripSamples(points, spacingKm);
  return buildStops(points, samples, lookup(samples, towns, spacingKm), {
    from: city("Start", 0),
    to,
    via: via ? viaOnRoute({ points }, via) : null,
    countries,
    spacingKm,
  });
}

const between = (stops: Stop[]) =>
  stops.filter((stop) => stop.kind === "town" || stop.kind === "mark");
const gaps = (stops: Stop[]) =>
  stops.slice(1).map((stop, index) => stop.km - (stops[index]?.km ?? 0));

describe("buildStops", () => {
  it("puts the trip's own places first and last, with towns or km marks between", () => {
    const points = straight(250);
    const stops = stopsAlong(points, [placeAt("Novo Mesto", 100, 23_000, 2)]);
    expect(stops.map((stop) => [stop.kind, stop.name, stop.countryCode])).toEqual([
      ["start", "Start", "HR"],
      ["town", "Novo Mesto", "SI"],
      ["mark", "", "SI"],
      ["end", "End", "SI"],
    ]);
    expect(stops[0]).toMatchObject({ km: 0, seconds: 0 });
    expect(stops[1]?.km).toBeCloseTo(100, 1);
    expect(stops[1]).toMatchObject({ id: "Novo Mesto", longitude: onMap(100, 2).longitude });
    // Spread evenly over what is left after the town: (250 − 100) / 2 on.
    expect(stops[2]).toMatchObject({ id: "km-175", km: 175, seconds: 6300 });
    expect(stops[3]).toMatchObject({ km: 250, seconds: 9000 });
  });

  it("prefers a much bigger town a little past the mark to a small one on it", () => {
    const small = placeAt("Small", 100, 5_000);
    // Scores 1.25 − 2 × 9 / 100 = 1.07 against the small town's 1.
    const stops = stopsAlong(straight(300), [small, placeAt("Big", 109, 50_000)]);
    expect(stops[1]?.name).toBe("Big");
    expect(stops[1]?.km).toBeCloseTo(109, 1);
    // The next stop is half of what is left on from the one taken, so the rest stay even.
    const taken = stops[1]?.km ?? 0;
    expect(stops[2]).toMatchObject({ kind: "mark", km: taken + (300 - taken) / 2 });
    // A town of 20,000 there scores 0.97 and loses.
    expect(stopsAlong(straight(300), [small, placeAt("Bigger", 109, 20_000)])[1]?.name).toBe(
      "Small",
    );
  });

  it("takes a small town on the road at the mark among big cities off it outside the window", () => {
    // Every sample that finds the town finds three cities scoring higher, all 8 km or more from
    // the mark at 25, outside its ±6.25 km window.
    const cities = [17, 33, 41].flatMap((km) =>
      [-6, 6].map((eastKm) => placeAt(`City ${km} ${eastKm}`, km, 500_000, eastKm)),
    );
    cities.push(placeAt("City 9", 9, 500_000, 6), placeAt("City 9 west", 9, 500_000, -6));
    const stops = stopsAlong(straight(100), [placeAt("On the road", 25, 6_000), ...cities], {
      spacingKm: 25,
    });
    expect(stops[1]).toMatchObject({ name: "On the road", kind: "town" });
    expect(stops[1]?.km).toBeCloseTo(25, 1);
  });

  it("takes no town more than 25% of the spacing from the mark, however big", () => {
    const towns = [placeAt("Before", 74, 5_000_000), placeAt("After", 126, 5_000_000)];
    expect(between(stopsAlong(straight(300), towns))[0]).toMatchObject({ kind: "mark", km: 100 });
  });

  it("takes a town up to 25% of the spacing from the mark when none is nearer", () => {
    const stop = between(stopsAlong(straight(300), [placeAt("Further on", 122, 5_000)]))[0];
    expect(stop).toMatchObject({ kind: "town", name: "Further on" });
    expect(stop?.km).toBeCloseTo(122, 1);
  });

  it("weighs how far off the road a town lies", () => {
    const towns = [placeAt("On the road", 100, 5_000), placeAt("Off the road", 100, 10_000, 12)];
    // 1.075 − 0.5 × 12 / 15 = 0.675 against 1.
    expect(stopsAlong(straight(300), towns)[1]?.name).toBe("On the road");
  });

  it("keeps stops 75–125% of the spacing apart, but each leg's last, and starts again at the via", () => {
    const sizes = [5_000, 20_000, 80_000, 300_000];
    // A town every 17 km, of varied size, but none from km 600 to 800.
    const towns = Array.from({ length: 58 }, (_, index) => index * 17 + 5)
      .filter((km) => km < 600 || km > 800)
      .map((km, index) => placeAt(`Town ${km}`, km, sizes[index % 4] ?? 5_000, (index % 3) - 1));
    const stops = stopsAlong(straight(1000), towns, { via: city("Via", 430) });
    const viaAt = stops.findIndex((stop) => stop.kind === "via");
    expect(stops[viaAt]?.km).toBe(430);
    for (const leg of [stops.slice(0, viaAt + 1), stops.slice(viaAt)]) {
      const legGaps = gaps(leg);
      for (const gap of legGaps.slice(0, -1)) {
        expect(gap).toBeGreaterThanOrEqual(75);
        expect(gap).toBeLessThanOrEqual(125);
      }
      expect(legGaps.at(-1)).toBeGreaterThanOrEqual(100 / 3);
    }
    const marks = stops.filter((stop) => stop.kind === "mark");
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) {
      expect(mark.km).toBeGreaterThan(600);
      expect(mark.km).toBeLessThan(900);
    }
    expect(new Set(stops.map((stop) => stop.id)).size).toBe(stops.length);
  });

  it("spreads the stops between two fixed points evenly, as many as the spacing fits, rounded", () => {
    // 1,000 km at 150: round(6.67) − 1 = 6 stops, every 1,000 / 7 km.
    const marks = between(stopsAlong(straight(1000), [], { spacingKm: 150 }));
    expect(marks.map((stop) => stop.km)).toEqual(
      Array.from({ length: 6 }, (_, index) => expect.closeTo(((index + 1) * 1000) / 7, 6)),
    );
  });

  it("spreads the rest evenly from a town placed off its target", () => {
    // The town at 120 is 20 km past its target of 100; the three after it share the 380 km left.
    const stops = between(stopsAlong(straight(500), [placeAt("Late", 120, 5_000)]));
    expect(stops.map((stop) => Math.round(stop.km))).toEqual([120, 215, 310, 405]);
  });

  it("places each town once and each stop past the last, through a run of late picks", () => {
    // Each town is worth more than the one before by more than its 1 km costs, so every stop
    // takes the last town its window reaches.
    const towns = Array.from({ length: 999 }, (_, index) => {
      const km = index + 1;
      return { town: placeAt(`T${km}`, km, 5_000 * 10 ** (km / 10)), at: road(km), offRoadKm: 0 };
    });
    const stops = spacedStops(straight(1000), towns, { fromKm: 0, toKm: 1000 }, 100, countries);
    // Each stop lands a quarter of the spacing late, so fewer fit than the 9 an even split
    // would make: the count is taken again from what is left after each.
    expect(stops).toHaveLength(7);
    expect(stops.every((stop) => stop.kind === "town")).toBe(true);
    expect(new Set(stops.map((stop) => stop.id)).size).toBe(stops.length);
    for (const [index, gap] of gaps(stops).entries()) {
      expect(gap, `gap ${index}`).toBeGreaterThanOrEqual(50);
      expect(gap, `gap ${index}`).toBeLessThanOrEqual(150);
    }
    // The first is the far edge of its window, 100 + 25.
    expect(stops[0]?.km).toBe(125);
    expect(stops.at(-1)?.km).toBeLessThanOrEqual(1000 - 100 / 3);
  });

  it("puts no stop within a third of the spacing of the end, however good the town", () => {
    // One stop between, at 117; the town at 214 is past the cut at 234 − 33.3 = 200.7.
    const stops = stopsAlong(straight(234), [placeAt("Near the end", 214, 50_000)]);
    expect(stops.map((stop) => [stop.kind, stop.km])).toEqual([
      ["start", 0],
      ["mark", 117],
      ["end", 234],
    ]);
  });

  it("leaves out a namesake of the end within a spacing of it, past the sample step", () => {
    const stops = stopsAlong(straight(300), [placeAt("end", 205, 500_000)]);
    expect(stops.filter((stop) => stop.name.toLowerCase() === "end")).toHaveLength(1);
    expect(stops.at(-2)).toMatchObject({ kind: "mark", km: 200 });
  });

  it("keeps a namesake of the start further than a spacing from it", () => {
    const stops = stopsAlong(straight(300), [placeAt("Start", 200, 50_000)]);
    expect(stops.filter((stop) => stop.name === "Start").map((stop) => stop.kind)).toEqual([
      "start",
      "town",
    ]);
  });

  it("lists a town on both ways when the route turns back at the stop on the way", () => {
    // North to km 200, then back on the same road.
    const points = Array.from({ length: 401 }, (_, km) => road(km, Math.min(km, 400 - km)));
    const stops = stopsAlong(points, [placeAt("Halfway", 100, 5_000, 1)], {
      via: city("Turn", 200),
      to: city("Start", 0),
    });
    expect(stops.map((stop) => [stop.name || stop.kind, Math.round(stop.km)])).toEqual([
      ["Start", 0],
      ["Halfway", 100],
      ["Turn", 200],
      ["Halfway", 300],
      ["Start", 400],
    ]);
  });

  it("lists a town once on a route passing the stop on the way", () => {
    const stops = stopsAlong(straight(400), [placeAt("Beside", 210, 5_000, 1)], {
      via: city("Via", 110),
    });
    expect(
      stops.filter((stop) => stop.name === "Beside").map((stop) => Math.round(stop.km)),
    ).toEqual([210]);
  });

  it("finds a town a large spacing's mark misses, with samples close enough to reach it", () => {
    expect(sampleStepKm(200)).toBe(27);
    expect(sampleStepKm(100)).toBe(25);
    // Sampled every 50 km, the points at 150 and 200 would both lie 25 km from it.
    const stops = stopsAlong(straight(500), [placeAt("Big", 175, 50_000)], { spacingKm: 200 });
    expect(stops[1]?.name).toBe("Big");
    expect(stops[1]?.km).toBeCloseTo(175, 1);
  });

  it("puts the stop on the way where the route passes closest, leaving out its namesakes", () => {
    const via = {
      city: { id: "n", name: "Novo Mesto", country: "Slovenia", ...onMap(80) },
      at: road(80),
      turnsBack: false,
    };
    const points = straight(117);
    const samples = tripSamples(points, 50);
    const towns = [placeAt("Novo Mesto", 50, 23_000)];
    const stops = buildStops(points, samples, lookup(samples, towns, 50), {
      from: city("Start", 0),
      to: city("End", 117),
      via,
      countries,
      spacingKm: 50,
    });
    expect(stops.map((stop) => [stop.kind, stop.name, stop.km])).toEqual([
      ["start", "Start", 0],
      ["mark", "", 40],
      ["via", "Novo Mesto", 80],
      ["end", "End", 117],
    ]);
    expect(stops[2]).toMatchObject({ id: "via", countryCode: "SI", seconds: 2880 });
  });

  it("places each town where the whole route passes it closest, though it looks only nearby", () => {
    const { routes } = JSON.parse(
      readFileSync(new URL("../../e2e/fixtures/api-routes.json", import.meta.url), "utf8"),
    ) as { routes: Route[] };
    for (const { points } of routes) {
      const samples = tripSamples(points, 25);
      // A town of varied size 2–12 km off the road by every other sample.
      const towns = samples.slice(1, -1).flatMap((sample, index) =>
        index % 2 === 0
          ? []
          : [
              {
                id: `t${index}`,
                name: `T${index}`,
                kind: "town" as const,
                population: 5_000 * (1 + (index % 7) ** 3),
                latitude: sample.latitude + ((index % 5) + 1) * 0.018,
                longitude: sample.longitude,
              },
            ],
      );
      const viaPoint = points[Math.floor(points.length / 2)] ?? road(0);
      for (const via of [null, { city: city("Via", 0), at: viaPoint, turnsBack: false }]) {
        const stops = buildStops(points, samples, lookup(samples, towns, 25), {
          from: city("Start", 0),
          to: city("End", 0),
          via: via && { ...via, city: { ...via.city, ...viaPoint } },
          countries,
          spacingKm: 25,
        });
        const placedTowns = stops.filter((stop) => stop.kind === "town");
        expect(placedTowns.length).toBeGreaterThan(20);
        for (const stop of placedTowns) {
          expect(stop.km).toBeCloseTo(projectOnRoute(points, stop)?.at.km ?? Number.NaN, 6);
        }
      }
    }
  });

  it("places a town at a hairpin's tip far along the road from the sample that found it", () => {
    // East and north km: up past the town, across, and down a hairpin towards it.
    const corners = [
      [0, 0],
      [0, 35],
      [11.5, 35],
      [11.5, 28.375],
      [11.5, 35],
      [40, 35],
      [40, 60],
    ] as const;
    const points: RoutePoint[] = [];
    let km = 0;
    for (const [index, [east, north]] of corners.entries()) {
      const [lastEast, lastNorth] = corners[index - 1] ?? [east, north];
      const length = Math.hypot(east - lastEast, north - lastNorth);
      const steps = Math.ceil(length * 4);
      for (let step = index === 0 ? 0 : 1; step <= steps; step++) {
        const share = steps > 0 ? step / steps : 0;
        const at = km + share * length;
        points.push({
          ...onMap(lastNorth + share * (north - lastNorth), lastEast + share * (east - lastEast)),
          km: at,
          seconds: at * 36,
        });
      }
      km += length;
    }
    const town = placeAt("Hairpin", 18.75, 5_000, 11.5);
    const samples = tripSamples(points, 25);
    const finders = lookup(samples, [town], 25).flatMap((near, index) =>
      near.length > 0 ? [samples[index + 1]?.km] : [],
    );
    // Found 11.5 km off the first pass only; the tip, 9.6 km off, is 34 km of road further.
    expect(finders).toEqual([18.75]);
    const tipKm = projectOnRoute(points, town)?.at.km ?? Number.NaN;
    expect(tipKm).toBeCloseTo(53.125, 1);
    const placed = placedTowns(points, samples, lookup(samples, [town], 25), {
      from: city("Start", 0),
      to: city("End", 60),
      countries,
      spacingKm: 25,
    });
    expect(placed.map(({ at }) => at.km)).toHaveLength(1);
    expect(placed[0]?.at.km).toBeCloseTo(tipKm, 6);
  });

  it("is empty without samples", () => {
    expect(buildStops([], [], [], { from, to, countries, spacingKm: 50 })).toEqual([]);
  });
});

describe("viaOnRoute", () => {
  const points = [0, 1, 2, 3, 4, 5, 6].map(sample);
  const city = { id: "v", name: "Via", country: "", latitude: 45.9, longitude: 15.95 };

  it("takes where the router says the route reaches the stop, with its time", () => {
    expect(viaOnRoute({ points, via: { km: 4.5, seconds: 200 } }, city)?.at).toMatchObject({
      km: 4.5,
      seconds: 200,
    });
  });

  it("sees a turn back by the route's shape, even round a loop that leaves at a right angle", () => {
    // North 20 km to the stop, a km east, then back south on a parallel road.
    const step = { north: 0.009, east: 0.013 };
    const loop = Array.from({ length: 42 }, (_, km) => ({
      latitude: 45.9 + step.north * (km <= 20 ? km : 20 - Math.max(0, km - 21)),
      longitude: 15.95 + (km <= 20 ? 0 : step.east),
      km,
      seconds: km * 40,
    }));
    const stop = viaOnRoute({ points: loop, via: { km: 20, seconds: 800 } }, city);
    expect(stop?.turnsBack).toBe(true);
    const straight = Array.from({ length: 42 }, (_, km) => sample(km));
    expect(viaOnRoute({ points: straight, via: { km: 20, seconds: 800 } }, city)?.turnsBack).toBe(
      false,
    );
  });

  it("falls back to the route's point nearest the stop", () => {
    expect(viaOnRoute({ points }, city)?.at.km).toBe(3);
    expect(viaOnRoute({ points: [] }, city)).toBeNull();
  });
});

describe("withNights", () => {
  const stopAt = (kind: Stop["kind"], name: string, km: number, eastKm = 0): Stop => ({
    id: name,
    kind,
    name,
    countryCode: "HR",
    ...onMap(km, eastKm),
    km,
    seconds: km * 36,
  });
  const route = { points: straight(300), countries };
  const listed = [
    stopAt("start", "Start", 0),
    stopAt("town", "Aville", 100),
    stopAt("town", "Beetown", 200),
    stopAt("end", "End", 300),
  ];
  const night = (name: string, km: number, eastKm = 0, back = false) => ({
    place: { id: name, name, country: "Croatia", ...onMap(km, eastKm) },
    back,
  });
  const names = (stops: Stop[]) => stops.map((stop) => stop.name);

  it("ends a day at the stop a night was chosen from, by its coordinates as stored", () => {
    const stored = (value: number) => Math.round(value * 100_000) / 100_000;
    const aville = night("Aville", 100);
    aville.place.latitude = stored(aville.place.latitude);
    expect(withNights(listed, route, null, [aville])).toEqual({
      stops: listed,
      nights: [1],
      ends: [{ night: aville, index: 1 }],
      setAside: [],
    });
  });

  it("takes a namesake within 5 km for a place found by search, not another place there", () => {
    expect(withNights(listed, route, null, [night("Aville", 101, 0.5)]).nights).toEqual([1]);
    const other = withNights(listed, route, null, [night("Ceeburg", 101, 0.5)]);
    expect(names(other.stops)).toEqual(["Start", "Aville", "Ceeburg", "Beetown", "End"]);
    expect(other.nights).toEqual([2]);
  });

  it("lists a night no stop stands for as its own stop where it lies on the route", () => {
    const { stops, nights } = withNights(listed, route, null, [
      night("Late", 250, 3),
      night("Early", 50, 3),
    ]);
    expect(names(stops)).toEqual(["Start", "Early", "Aville", "Beetown", "Late", "End"]);
    expect(nights).toEqual([1, 4]);
    expect(stops[1]).toMatchObject({ kind: "night", countryCode: "SI", seconds: 50 * 36 });
    expect(stops[1]?.km).toBeCloseTo(50);
    expect(stops[1]?.id).toBe(`night-${onMap(50, 3).latitude}-${onMap(50, 3).longitude}`);
  });

  it("ends a day at a place chosen twice only once", () => {
    const twice = withNights(listed, route, null, [night("Mid", 150, 1), night("Mid", 150, 1)]);
    expect(twice.nights).toEqual([2]);
    expect(twice.stops).toHaveLength(5);
  });

  it("sets aside a night off the route or within 10 km of its ends", () => {
    const { stops, nights, setAside } = withNights(listed, route, null, [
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
    expect(names(stops)).toContain("Fine");
    expect(nights).toEqual([3]);
  });

  it("knows a place found by search for a night already chosen, by its stop or where set aside", () => {
    const placed = withNights(listed, route, null, [
      night("Aville", 100),
      night("Ravenna", 150, 40),
    ]);
    // Found by search: a little off the town list's coordinates.
    expect(isChosenNight(placed, night("Aville", 101, 0.5).place)).toBe(true);
    expect(isChosenNight(placed, night("Ravenna", 150, 40).place)).toBe(true);
    expect(isChosenNight(placed, night("Beetown", 200).place)).toBe(false);
    expect(isChosenNight(placed, night("Ceeburg", 101, 0.5).place)).toBe(false);
  });

  describe("on a route that turns back at its stop on the way", () => {
    // North 100 km to the stop, then back south beside the same road.
    const points = Array.from({ length: 201 }, (_, km) => ({
      ...onMap(km <= 100 ? km : 200 - km, km <= 100 ? 0 : 0.5),
      km,
      seconds: km * 36,
    }));
    const via = viaOnRoute({ points, via: { km: 100, seconds: 3600 } }, city("Top", 100));
    const passedTwice = [
      stopAt("start", "Start", 0),
      { ...stopAt("town", "Aville", 50), km: 50 },
      { ...stopAt("via", "Top", 100), km: 100 },
      { ...stopAt("town", "Aville", 50), km: 150 },
      { ...stopAt("end", "End", 0), km: 200 },
    ];

    it("ends the day at the pass the night was chosen on", () => {
      expect(via?.turnsBack).toBe(true);
      const turning = { points, countries };
      expect(withNights(passedTwice, turning, via, [night("Aville", 50)]).nights).toEqual([1]);
      expect(withNights(passedTwice, turning, via, [night("Aville", 50, 0, true)]).nights).toEqual([
        3,
      ]);
    });

    it("lists a night of its own on the way back past a town listed only on the way out", () => {
      const once = passedTwice.filter((_, index) => index !== 3);
      const { stops, nights } = withNights(once, { points, countries }, via, [
        night("Aville", 50, 0, true),
      ]);
      expect(nights).toEqual([3]);
      expect(stops[3]).toMatchObject({ kind: "night", name: "Aville" });
      expect(stops[3]?.km).toBeCloseTo(150, 0);
    });
  });
});

describe("weatherAt", () => {
  const hour = (iso: string): TimedWeather => ({
    time: Date.parse(iso),
    temperature: 5,
    code: 61,
    precipitation: 1.2,
    precipitationProbability: 80,
    windSpeed: 12,
  });
  const hours = [hour("2026-12-19T00:00Z"), hour("2026-12-19T01:00Z"), hour("2026-12-19T02:00Z")];
  const days = { from: Date.parse("2026-12-19T00:00Z"), to: Date.parse("2026-12-19T23:00Z") };

  it("takes the hour nearest the arrival", () => {
    expect(weatherAt(hours, Date.parse("2026-12-19T01:29Z"), days)).toEqual({
      status: "found",
      weather: hours[1],
    });
    expect(weatherAt(hours, Date.parse("2026-12-19T01:31Z"), days)).toEqual({
      status: "found",
      weather: hours[2],
    });
  });

  it("says whether an arrival is before or beyond the forecast", () => {
    expect(weatherAt(hours, Date.parse("2026-12-18T20:00Z"), days)).toEqual({ status: "past" });
    expect(weatherAt(hours, Date.parse("2026-12-19T05:00Z"), days)).toEqual({ status: "beyond" });
    expect(weatherAt([], Date.parse("2026-12-18T20:00Z"), days)).toEqual({ status: "past" });
    expect(weatherAt([], Date.parse("2026-12-21T00:00Z"), days)).toEqual({ status: "beyond" });
  });

  it("tells an hour left out of the answer from one past its last hour", () => {
    const holed = [hours[0], hours[2]].filter((hour) => hour !== undefined);
    expect(weatherAt(holed, Date.parse("2026-12-19T01:00Z"), days)).toEqual({ status: "missing" });
    expect(weatherAt(holed, Date.parse("2026-12-19T03:00Z"), days)).toEqual({ status: "beyond" });
  });
});

describe("stopsWithin and hoursByStop", () => {
  // Leaving at 00:00 UTC, the stops are reached at 00:00, 01:40, 03:20, 05:00 and 06:40.
  const points = [0, 150, 300, 450, 600].map(sample);
  const stops = buildStops(points, points, [], { from, to, countries, spacingKm: 150 });
  const departure = Date.parse("2026-12-19T00:00Z");
  const days = { from: Date.parse("2026-12-19T01:00Z"), to: Date.parse("2026-12-19T05:00Z") };

  it("asks only about the stops reached within the days, and gives each stop its own hours", () => {
    const arrivals = stops.map((stop) => departure + stop.seconds * 1000);
    const asked = stopsWithin(stops, arrivals, days);
    expect(asked.map((stop) => stop.km)).toEqual([150, 300, 450]);
    const fetched = asked.map((stop) => [
      {
        time: stop.km,
        temperature: 0,
        code: 0,
        precipitation: 0,
        precipitationProbability: 0,
        windSpeed: 0,
      },
    ]);
    expect(hoursByStop(arrivals, days, fetched).map((hours) => hours[0]?.time ?? null)).toEqual([
      null,
      150,
      300,
      450,
      null,
    ]);
  });
});

describe("tripSamples", () => {
  const route = (km: number) => Array.from({ length: km + 1 }, (_, index) => sample(index));

  it("samples every quarter of the spacing on a route of ordinary length", () => {
    expect(tripSamples(route(60), 100).map((point) => point.km)).toEqual([0, 25, 50, 60]);
  });

  it("spaces a very long route's samples wider, evenly, to stay within the lookup's limit", () => {
    const samples = tripSamples(route(30_000), 25);
    expect(samples.length - 2).toBeLessThanOrEqual(MAX_TOWN_SAMPLES);
    expect(samples.length - 2).toBeGreaterThan(MAX_TOWN_SAMPLES - 2);
    const gaps = samples.slice(1, -1).map((point, index) => point.km - (samples[index]?.km ?? 0));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.01);
  });
});

describe("tripSpan", () => {
  it("runs from the departure to the last arrival", () => {
    expect(tripSpan(1_000_000, [1_000_000, 2_000_000, 9_000_000])).toEqual({
      from: 1_000_000,
      to: 9_000_000,
    });
    expect(tripSpan(5, [])).toEqual({ from: 5, to: 5 });
  });
});
