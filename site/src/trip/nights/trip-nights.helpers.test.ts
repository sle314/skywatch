import { describe, expect, it } from "vitest";
import {
  legAt,
  nightsOnFind,
  nightsWith,
  nightsWithout,
  searchedNight,
  stopNight,
} from "@/trip/nights/trip-nights.helpers";
import type { Stop } from "@/trip/stops/stops";

describe("nightsOnFind", () => {
  const zagreb = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
  const lisbon = { ...zagreb, id: "l", name: "Lisbon", latitude: 38.72, longitude: -9.13 };
  const lyon = { ...zagreb, id: "y", name: "Lyon", latitude: 45.76, longitude: 4.83 };
  const oslo = { ...zagreb, id: "o", name: "Oslo", latitude: 59.91, longitude: 10.75 };
  const nights = [{ place: lyon, leg: 0 }];
  const trip = { from: zagreb, vias: [], to: lisbon, nights };

  it("keeps the nights for the same start and destination, either way round", () => {
    expect(nightsOnFind({ from: zagreb, vias: [], to: lisbon }, null, trip)).toBe(nights);
    expect(nightsOnFind({ from: lisbon, vias: [], to: zagreb }, null, trip)).toEqual(nights);
  });

  it("swaps each night's pass when the start and destination swap round a stop on the way", () => {
    const passes = [
      { place: lyon, leg: 0 },
      { place: oslo, leg: 1 },
    ];
    const turning = { from: zagreb, vias: [oslo], to: lisbon, nights: passes };
    expect(nightsOnFind({ from: lisbon, vias: [oslo], to: zagreb }, null, turning)).toEqual([
      { place: lyon, leg: 1 },
      { place: oslo, leg: 0 },
    ]);
    expect(nightsOnFind({ from: zagreb, vias: [oslo], to: lisbon }, null, turning)).toBe(passes);
    // Without a stop on the way the route passes each place once.
    expect(nightsOnFind({ from: lisbon, vias: [], to: zagreb }, null, turning)).toEqual([
      { place: lyon, leg: 0 },
      { place: oslo, leg: 0 },
    ]);
  });

  it("keeps them for a new stop on the way, placing those past the old one by nearest pass", () => {
    const passes = [
      { place: lyon, leg: 0 },
      { place: oslo, leg: 1 },
    ];
    const turning = { from: zagreb, vias: [oslo], to: lisbon, nights: passes };
    // Leg 2 is past the new trip's last, so the way back isn't taken for the way out.
    expect(nightsOnFind({ from: zagreb, vias: [lyon], to: lisbon }, null, turning)).toEqual([
      { place: lyon, leg: 0 },
      { place: oslo, leg: 2 },
    ]);
    expect(nightsOnFind({ from: zagreb, vias: [oslo], to: lisbon }, null, trip)).toEqual(nights);
  });

  it("keeps each night on the stretch after the same place to pass as others come and go", () => {
    const madrid = { ...zagreb, id: "m", name: "Madrid", latitude: 40.42, longitude: -3.7 };
    const passes = [
      { place: lyon, leg: 0 },
      { place: madrid, leg: 1 },
      { place: lyon, leg: 2 },
    ];
    const turning = { from: zagreb, vias: [oslo, lisbon], to: zagreb, nights: passes };
    // A place added before Oslo moves the nights past it one leg on, the way back included.
    expect(
      nightsOnFind({ from: zagreb, vias: [madrid, oslo, lisbon], to: zagreb }, null, turning),
    ).toEqual([
      { place: lyon, leg: 0 },
      { place: madrid, leg: 2 },
      { place: lyon, leg: 3 },
    ]);
    // Oslo dropped: the night after it can't be told, the one after Lisbon keeps its stretch.
    expect(nightsOnFind({ from: zagreb, vias: [lisbon], to: zagreb }, null, turning)).toEqual([
      { place: lyon, leg: 0 },
      { place: madrid, leg: 2 },
      { place: lyon, leg: 1 },
    ]);
    // The same place twice can't tell its passes apart.
    expect(
      nightsOnFind({ from: zagreb, vias: [oslo, oslo, lisbon], to: zagreb }, null, turning)[1],
    ).toEqual({ place: madrid, leg: 4 });
  });

  it("counts from the other end when swapped round another stop on the way", () => {
    const chosen = { from: zagreb, vias: [], to: lisbon, nights: [{ place: lyon, leg: 0 }] };
    expect(nightsOnFind({ from: lisbon, vias: [oslo], to: zagreb }, null, chosen)).toEqual([
      { place: lyon, leg: 0 },
    ]);
    const passes = { from: zagreb, vias: [oslo], to: lisbon, nights: [{ place: lyon, leg: 1 }] };
    expect(nightsOnFind({ from: lisbon, vias: [lyon], to: zagreb }, null, passes)).toEqual([
      { place: lyon, leg: 0 },
    ]);
  });

  it("keeps a night past the last place to pass past the last when swapped", () => {
    const past = { from: zagreb, vias: [oslo], to: lisbon, nights: [{ place: lyon, leg: 2 }] };
    expect(nightsOnFind({ from: lisbon, vias: [oslo], to: zagreb }, null, past)).toEqual([
      { place: lyon, leg: 2 },
    ]);
    expect(nightsOnFind({ from: lisbon, vias: [oslo, lyon], to: zagreb }, null, past)).toEqual([
      { place: lyon, leg: 3 },
    ]);
  });

  it("takes a kept trip's nights while it waits, else the nights shown", () => {
    const shown = { ...trip, nights: [...nights, { place: oslo, leg: 0 }] };
    const waiting = { ...trip, vias: [], route: 0 };
    const draft = { from: zagreb, vias: [], to: lisbon };
    expect(nightsOnFind(draft, null, shown)).toBe(shown.nights);
    expect(nightsOnFind(draft, waiting, shown)).toBe(nights);
  });

  it("drops them for a new start or destination", () => {
    expect(nightsOnFind({ from: zagreb, vias: [], to: oslo }, null, trip)).toEqual([]);
    expect(nightsOnFind({ from: oslo, vias: [], to: lisbon }, null, trip)).toEqual([]);
  });
});

describe("choosing a stop's night", () => {
  const stop: Stop = {
    id: "town-1",
    kind: "town",
    name: "Lyon",
    countryCode: "FR",
    latitude: 45.76,
    longitude: 4.83,
    km: 900,
    seconds: 30_000,
    altitude: null,
  };
  const at = (km: number) => ({ latitude: 0, longitude: 0, km, seconds: 0 });
  const top = { id: "t", name: "Top", country: "", latitude: 0, longitude: 0 };

  it("counts the stops on the way before a km as its leg, whether or not the route turns back", () => {
    const vias = [
      { city: top, at: at(200), turnsBack: false },
      { city: top, at: at(500), turnsBack: true },
    ];
    expect([100, 300, 600].map((km) => legAt(vias, km))).toEqual([0, 1, 2]);
    const passing = vias.map((via) => ({ ...via, turnsBack: false }));
    expect([100, 300, 600].map((km) => legAt(passing, km))).toEqual([0, 1, 2]);
    expect(legAt([], 600)).toBe(0);
    expect(stopNight(stop, vias).leg).toBe(2);
  });

  it("keeps the stop's name, country and spot", () => {
    expect(stopNight(stop, [])).toEqual({
      place: {
        id: "45.76-4.83",
        name: "Lyon",
        country: "France",
        latitude: 45.76,
        longitude: 4.83,
      },
      leg: 0,
    });
  });

  describe("by search, on a route that turns back at its stop on the way", () => {
    // North a degree to the stop, then back south a fifth of a degree east (about 22 km).
    const points = Array.from({ length: 201 }, (_, step) => ({
      latitude: step <= 100 ? step / 100 : (200 - step) / 100,
      longitude: step <= 100 ? 0 : 0.2,
      km: step,
      seconds: step * 36,
    }));
    const turning = { city: top, at: points[100] ?? at(100), turnsBack: true };
    const spot = (longitude: number) => ({ ...top, latitude: 0.5, longitude });

    it("takes the pass nearer the place, the way out when both are about as near", () => {
      expect(searchedNight({ points }, [turning], spot(0.19)).leg).toBe(1);
      expect(searchedNight({ points }, [turning], spot(0.01)).leg).toBe(0);
      expect(searchedNight({ points }, [turning], spot(0.1)).leg).toBe(0);
    });

    it("counts the legs between every stop on the way", () => {
      const passed = { city: top, at: points[50] ?? at(50), turnsBack: false };
      expect(searchedNight({ points }, [passed, turning], spot(0.19)).leg).toBe(2);
      expect(searchedNight({ points }, [passed, turning], spot(0.01)).leg).toBe(0);
    });

    it("counts the stops on the way before the nearest pass on a route that doesn't turn back", () => {
      const passing = { ...turning, turnsBack: false };
      expect(searchedNight({ points }, [passing], spot(0.19))).toEqual({
        place: spot(0.19),
        leg: 1,
      });
      expect(searchedNight({ points }, [passing], spot(0.01)).leg).toBe(0);
      expect(searchedNight({ points }, [], spot(0.19)).leg).toBe(0);
      expect(searchedNight(null, [passing], spot(0.19)).leg).toBe(0);
    });
  });

  const place = (name: string) => ({ id: name, name, country: "", latitude: 0, longitude: 0 });
  const night = (name: string) => ({ place: place(name), leg: 0 });
  const [a, b, c, off] = [night("A"), night("B"), night("C"), night("Off")];

  it("adds a night in route order, the nights set aside after", () => {
    const ends = [
      { night: a, index: 2 },
      { night: c, index: 9 },
    ];
    const setAside = [{ night: off, reason: "offRoute" as const, offRoadKm: 40 }];
    expect(nightsWith(ends, setAside, [{ night: b, index: 5 }])).toEqual([a, b, c, off]);
  });

  it("drops every night ending the day at a stop", () => {
    const twice = night("A");
    const ends = [
      { night: a, index: 2 },
      { night: twice, index: 2 },
      { night: c, index: 9 },
    ];
    expect(nightsWithout([a, twice, c, off], ends, 2)).toEqual([c, off]);
  });
});
