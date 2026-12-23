import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_TOWN_SAMPLES } from "@/routing/api.helpers";
import { projectOnRoute } from "@/routing/geometry";
import type { Route, RoutePoint, Town } from "@/routing/types";
import { planStops } from "@/trip/day-ends";
import {
  countryAt,
  hoursByStop,
  nightOnRoute,
  placedTowns,
  type Stop,
  sampleStepKm,
  spacedStops,
  stopsWithin,
  townRadiusKm,
  townStop,
  tripSamples,
  tripSpan,
  viasOnRoute,
  weatherAt,
} from "@/trip/stops";
import {
  city,
  countries,
  lookup,
  onMap,
  placeAt,
  polyline,
  road,
  straight,
} from "@/trip/stops.fixture";
import { parseTrip, placeParam } from "@/trip/trip-url";
import type { City, TimedWeather } from "@/weather/types";

const from = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
const to = { id: "l", name: "Ljubljana", country: "Slovenia", latitude: 46.05, longitude: 14.51 };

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

describe("townStop", () => {
  it("puts a town in its own country when the data says, else in the road's", () => {
    const across = { ...placeAt("Across", 100, 5_000, 10), countryCode: "AT" };
    expect(townStop({ town: across, at: road(100), offRoadKm: 10 }, countries).countryCode).toBe(
      "AT",
    );
    const unknown = placeAt("Unknown", 100, 5_000, 10);
    expect(townStop({ town: unknown, at: road(100), offRoadKm: 10 }, countries).countryCode).toBe(
      "SI",
    );
  });
});

function stopsAlong(
  points: RoutePoint[],
  towns: Town[],
  { spacingKm = 100, vias = [] as City[], to = city("End", points.at(-1)?.km ?? 0) } = {},
) {
  const samples = tripSamples(points, spacingKm);
  return planStops(points, samples, lookup(samples, towns, spacingKm), {
    from: city("Start", 0),
    to,
    vias: viasOnRoute({ points }, vias),
    countries,
    ferries: [],
    spacingKm,
    drive: [],
    nights: [],
  }).stops;
}

const between = (stops: Stop[]) =>
  stops.filter((stop) => stop.kind === "town" || stop.kind === "mark");
const gaps = (stops: Stop[]) =>
  stops.slice(1).map((stop, index) => stop.km - (stops[index]?.km ?? 0));

describe("planStops without hours or nights", () => {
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

  it("gives each stop the road's height where it sits, or none without heights", () => {
    // Climbing 2 m a km.
    const points = straight(250).map((point) => ({ ...point, altitude: point.km * 2 }));
    const stops = stopsAlong(points, [placeAt("Novo Mesto", 100, 23_000, 2)]);
    expect(stops.map((stop) => stop.altitude)).toEqual([0, 200, 350, 500]);
    expect(stopsAlong(straight(250), []).every((stop) => stop.altitude === null)).toBe(true);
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
    const stops = stopsAlong(straight(1000), towns, { vias: [city("Via", 430)] });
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
      vias: [city("Turn", 200)],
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

  it("places towns per stretch between turnarounds, with a stop passed before one", () => {
    // North to km 300, passing Mid at 100, then back on the same road past Mid again.
    const points = Array.from({ length: 601 }, (_, km) => road(km, Math.min(km, 600 - km)));
    const stops = stopsAlong(points, [placeAt("Halfway", 200, 5_000, 1)], {
      vias: [city("Mid", 100), city("Turn", 300)],
      to: city("Start", 0),
    });
    expect(stops.map((stop) => [stop.name || stop.kind, Math.round(stop.km)])).toEqual([
      ["Start", 0],
      ["Mid", 100],
      ["Halfway", 200],
      ["Turn", 300],
      ["Halfway", 400],
      ["mark", 500],
      ["Start", 600],
    ]);
    expect(stops.filter((stop) => stop.kind === "via").map((stop) => stop.id)).toEqual([
      "via-0",
      "via-1",
    ]);
  });

  it("lists a town once on a route passing the stop on the way", () => {
    const stops = stopsAlong(straight(400), [placeAt("Beside", 210, 5_000, 1)], {
      vias: [city("Via", 110)],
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
    const stops = planStops(points, samples, lookup(samples, towns, 50), {
      from: city("Start", 0),
      to: city("End", 117),
      vias: [via],
      countries,
      ferries: [],
      spacingKm: 50,
      drive: [],
      nights: [],
    }).stops;
    expect(stops.map((stop) => [stop.kind, stop.name, stop.km])).toEqual([
      ["start", "Start", 0],
      ["mark", "", 40],
      ["via", "Novo Mesto", 80],
      ["end", "End", 117],
    ]);
    expect(stops[2]).toMatchObject({ id: "via-0", countryCode: "SI", seconds: 2880 });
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
        const stops = planStops(points, samples, lookup(samples, towns, 25), {
          from: city("Start", 0),
          to: city("End", 0),
          vias: via ? [{ ...via, city: { ...via.city, ...viaPoint } }] : [],
          countries,
          ferries: [],
          spacingKm: 25,
          drive: [],
          nights: [],
        }).stops;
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
      vias: [],
      countries,
      spacingKm: 25,
    });
    expect(placed.map(({ at }) => at.km)).toHaveLength(1);
    expect(placed[0]?.at.km).toBeCloseTo(tipKm, 6);
  });

  it("is empty without samples", () => {
    const none = {
      from,
      to,
      vias: [],
      countries,
      ferries: [],
      spacingKm: 50,
      drive: [],
      nights: [],
    };
    expect(planStops([], [], [], none).stops).toEqual([]);
  });
});

describe("nightOnRoute", () => {
  // North to km 300, passing Mid at 100, then back south on a road 2 km east of the way out.
  const points = Array.from({ length: 601 }, (_, km) => ({
    ...onMap(Math.min(km, 600 - km), km > 300 ? 2 : 0),
    km,
    seconds: km * 36,
  }));
  const vias = viasOnRoute({ points }, [city("Mid", 100), city("Turn", 300)]);
  // Half a km east of the way out, so 1.5 km off the way back.
  const place = { id: "x", name: "X", country: "", ...onMap(200, 0.5) };
  const kmFor = (leg: number) => nightOnRoute({ points }, vias, { place, leg })?.at.km;

  it("projects a night on the stretch it was chosen on", () => {
    expect(vias.map((via) => via.turnsBack)).toEqual([false, true]);
    expect(kmFor(1)).toBeCloseTo(200, 0);
    expect(kmFor(2)).toBeCloseTo(400, 0);
  });

  it("falls back to the whole route for a stale leg, far off or past the stops", () => {
    // Leg 0 ends at Mid, 100 km short of the place.
    expect(kmFor(0)).toBeCloseTo(200, 0);
    expect(kmFor(9)).toBeCloseTo(200, 0);
  });

  it("reads an old link's night marked 2 as on the way back from its one stop on the way", () => {
    const query = new URLSearchParams({
      from: placeParam(city("Start", 0)),
      via: placeParam(city("Turn", 300)),
      to: placeParam(city("Start", 0)),
    });
    query.append("night", `${placeParam(place)},2`);
    const trip = parseTrip(query);
    const [night] = trip.nights;
    expect(night?.leg).toBe(1);
    const turn = viasOnRoute({ points }, trip.via ? [trip.via] : []);
    expect(night && nightOnRoute({ points }, turn, night)?.at.km).toBeCloseTo(400, 0);
  });
});

describe("nightOnRoute after a place to pass is added before the turnaround", () => {
  // North to X at km 200, back south to km 300, then east to B: Y at km 60 was added later.
  const points = polyline([
    [0, 0],
    [200, 0],
    [100, 0],
    [100, 100],
  ]);
  const vias = viasOnRoute(
    {
      points,
      vias: [
        { km: 60, seconds: 2160 },
        { km: 200, seconds: 7200 },
      ],
    },
    [city("Y", 60), city("X", 200)],
  );
  // On the way east, 20 km from the way out: chosen as leg 1 when that meant X to B.
  const place = { id: "x", name: "N", country: "", ...onMap(100, 20) };
  const kmFor = (leg: number) => nightOnRoute({ points }, vias, { place, leg })?.at.km;

  it("takes a leg passing the night much farther than another as stale", () => {
    expect(vias.map((via) => via.turnsBack)).toEqual([false, true]);
    // Leg 1 now runs Y to X, 20 km west of the night: within reach, but no pass of it.
    expect(kmFor(1)).toBeCloseTo(320, 0);
    expect(kmFor(2)).toBeCloseTo(320, 0);
  });
});

describe("nightOnRoute on a route crossing itself", () => {
  // North 100 km, east 50, south 50, then west through the way out at km 250 and on 50 km more.
  const points = polyline([
    [0, 0],
    [100, 0],
    [100, 50],
    [50, 50],
    [50, -50],
  ]);
  const vias = viasOnRoute({ points }, [
    { ...city("North", 0), ...onMap(100, 25) },
    { ...city("West", 0), ...onMap(50, -25) },
  ]);
  // Nearer the way out than the way across, so the whole route meets it on the way out.
  const place = { id: "x", name: "X", country: "", ...onMap(50.4, 0.3) };
  const kmFor = (leg: number) => nightOnRoute({ points }, vias, { place, leg })?.at.km;

  it("projects a night on the pass it was chosen on, though the route never turns back", () => {
    expect(vias.map((via) => via.turnsBack)).toEqual([false, false]);
    expect(kmFor(0)).toBeCloseTo(50.4, 0);
    expect(kmFor(1)).toBeCloseTo(249.7, 0);
  });

  it("falls back to the whole route for a leg passing the night farther than it", () => {
    // The last leg runs 25 km west of the night: within reach, but no pass of it.
    expect(kmFor(2)).toBeCloseTo(50.4, 0);
  });
});

describe("viasOnRoute", () => {
  const points = [0, 1, 2, 3, 4, 5, 6].map(sample);
  const city = { id: "v", name: "Via", country: "", latitude: 45.9, longitude: 15.95 };

  it("takes where the router says the route reaches the stop, with its time", () => {
    expect(viasOnRoute({ points, vias: [{ km: 4.5, seconds: 200 }] }, [city])[0]?.at).toMatchObject(
      {
        km: 4.5,
        seconds: 200,
      },
    );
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
    const stop = viasOnRoute({ points: loop, vias: [{ km: 20, seconds: 800 }] }, [city])[0];
    expect(stop?.turnsBack).toBe(true);
    const straight = Array.from({ length: 42 }, (_, km) => sample(km));
    expect(
      viasOnRoute({ points: straight, vias: [{ km: 20, seconds: 800 }] }, [city])[0]?.turnsBack,
    ).toBe(false);
  });

  it("falls back to the route's point nearest the stop", () => {
    expect(viasOnRoute({ points }, [city])[0]?.at.km).toBe(3);
    expect(viasOnRoute({ points: [] }, [city])).toEqual([]);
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
    windGusts: null,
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
  const stops = planStops(points, points, [], {
    from,
    to,
    vias: [],
    countries,
    ferries: [],
    spacingKm: 150,
    drive: [],
    nights: [],
  }).stops;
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
        windGusts: null,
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
