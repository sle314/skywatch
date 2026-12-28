import { describe, expect, it } from "vitest";
import { MAX_VIAS, type TripNight, type TripSettings } from "@/trip/address/trip-url";
import {
  chosenOnSamePass,
  nightsOnRoute,
  sleepElsewhereKind,
  sleepElsewhereTrip,
  viaInsertIndex,
} from "@/trip/nights/sleep-elsewhere.helpers";
import type { Stop, ViaOnRoute } from "@/trip/stops/stops";

const place = (name: string, latitude: number, longitude = 0) => ({
  id: name,
  name,
  country: "",
  latitude,
  longitude,
});

// Two degrees due north, a point every hundredth of a degree (about 1.1 km).
const KM_PER_STEP = 1.112;
const straight = {
  points: Array.from({ length: 201 }, (_, step) => ({
    latitude: step / 100,
    longitude: 0,
    km: step * KM_PER_STEP,
    seconds: step * 40,
  })),
};
const viaAt = (name: string, step: number, turnsBack = false): ViaOnRoute => {
  const at = straight.points[step];
  if (!at) throw new Error("no such point");
  return { city: place(name, at.latitude), at, turnsBack };
};

const settings = (vias: ViaOnRoute[], nights: TripNight[]): TripSettings => ({
  from: place("Start", 0),
  vias: vias.map((via) => via.city),
  to: place("End", 2),
  timed: true,
  depart: "2026-12-21T08:00",
  spacing: 75,
  route: 2,
  drive: [6, 7],
  nights,
  leaveAt: ["07:30"],
});

/** The trip `sleepElsewhereTrip` builds, where it can place the town. */
function tripVia(...args: Parameters<typeof sleepElsewhereTrip>): TripSettings {
  const trip = sleepElsewhereTrip(...args);
  if (!trip) throw new Error("the town couldn't be placed");
  return trip;
}

const legs = (trip: TripSettings) => trip.nights.map((night) => [night.place.name, night.leg]);

describe("viaInsertIndex", () => {
  const vias = [viaAt("A", 45), viaAt("B", 135)];

  it("puts a place before the first one passed further along, else at the end", () => {
    expect(viaInsertIndex(vias, 20)).toBe(0);
    expect(viaInsertIndex(vias, 100)).toBe(1);
    expect(viaInsertIndex(vias, 300)).toBe(2);
    expect(viaInsertIndex([], 100)).toBe(0);
  });
});

describe("sleepElsewhereKind", () => {
  it("counts a place within 5 km of the route as on it, and one farther as off it", () => {
    expect(sleepElsewhereKind(straight, [], place("Near", 1, 0.04), 0)).toBe("onRoute");
    expect(sleepElsewhereKind(straight, [], place("Off", 1, 0.2), 0)).toBe("offRoute");
  });

  it("refuses a place on the route within 10 km of the start or the end", () => {
    expect(sleepElsewhereKind(straight, [], place("Start town", 0.05, 0.02), 0)).toBe("atEnd");
    expect(sleepElsewhereKind(straight, [], place("End town", 1.95, 0.02), 0)).toBe("atEnd");
    expect(sleepElsewhereKind(straight, [], place("Past start", 0.1, 0.02), 0)).toBe("onRoute");
  });

  it("refuses a town off the route that meets it within 10 km of the start or the end", () => {
    // 3 km along the road and 7 km off it, and the same before the end.
    expect(sleepElsewhereKind(straight, [], place("Off start", 0.027, 0.063), 0)).toBe("atEnd");
    expect(sleepElsewhereKind(straight, [], place("Off end", 1.973, 0.063), 0)).toBe("atEnd");
  });

  it("passes a town off the route that lies far beyond an end, though it meets the route there", () => {
    // 40 km past the end, and 15 km off the road 5 km after the start.
    expect(sleepElsewhereKind(straight, [], place("Beyond", 2.36), 0)).toBe("offRoute");
    expect(sleepElsewhereKind(straight, [], place("Aside", 0.045, 0.19), 0)).toBe("offRoute");
  });

  it("refuses a town off the route once the trip passes as many places as it can", () => {
    const vias = Array.from({ length: MAX_VIAS }, (_, index) => viaAt(`Via ${index}`, 20 + index));
    expect(sleepElsewhereKind(straight, vias, place("Off", 1, 0.2), MAX_VIAS)).toBe("full");
    expect(sleepElsewhereKind(straight, vias, place("Near", 1, 0.04), MAX_VIAS)).toBe("onRoute");
    expect(
      sleepElsewhereTrip(settings(vias, []), straight, vias, place("Off", 1, 0.2), [], 0),
    ).toBeNull();
  });

  it("can't place a town when the route has no point to meet it", () => {
    expect(sleepElsewhereKind({ points: [] }, [], place("Off", 1, 0.2), 0)).toBe("unplaceable");
  });

  it("can't place a town off the route while the route doesn't show every place to pass", () => {
    const vias = [viaAt("A", 50)];
    expect(sleepElsewhereKind(straight, vias, place("Off", 1, 0.2), 2)).toBe("unplaceable");
    // A town on the route adds no place to pass, so the count doesn't matter.
    expect(sleepElsewhereKind(straight, vias, place("Near", 1, 0.04), 2)).toBe("onRoute");
  });
});

describe("sleepElsewhereTrip", () => {
  // About 22 km east of the route, a degree north (about 111 km).
  const town = place("Town", 1, 0.2);

  describe("on a route that doesn't turn back", () => {
    const vias = [viaAt("A", 50), viaAt("B", 150)];

    it("passes the town between the places it lies between, its night on the leg arriving there", () => {
      const next = tripVia(settings(vias, []), straight, vias, town, [], 0);
      expect(next.vias.map((via) => via.name)).toEqual(["A", "Town", "B"]);
      expect(next.nights).toEqual([{ place: town, leg: 1 }]);
    });

    it("gives every night the number of places passed before it, the new one counted", () => {
      const nights = [
        { place: place("Early", 0.2), leg: 0 },
        { place: place("Before", 0.9), leg: 0 },
        { place: place("Past", 1.15), leg: 0 },
        { place: place("Late", 1.8), leg: 0 },
      ];
      const next = tripVia(settings(vias, nights), straight, vias, town, [], 9);
      // So a route turning back at the town keeps a night just past it on the way back.
      expect(legs(next)).toEqual([
        ["Early", 0],
        ["Before", 1],
        ["Town", 1],
        ["Past", 2],
        ["Late", 3],
      ]);
    });

    it("keeps a set-aside night's leg, moved up one past the new place", () => {
      const nights = [
        { place: place("Far", 0.5, 5), leg: 0 },
        { place: place("Farther", 1.5, 5), leg: 2 },
      ];
      const next = tripVia(settings(vias, nights), straight, vias, town, [], 9);
      expect(legs(next)).toEqual([
        ["Town", 1],
        ["Far", 0],
        ["Farther", 3],
      ]);
    });
  });

  describe("on a route that turns back", () => {
    // North a degree to the turn, then back south a fifth of a degree east (about 22 km).
    const turning = {
      points: Array.from({ length: 201 }, (_, step) => ({
        latitude: step <= 100 ? step / 100 : (200 - step) / 100,
        longitude: step <= 100 ? 0 : 0.2,
        km: step,
        seconds: step * 36,
      })),
    };
    const top = turning.points[100];
    if (!top) throw new Error("no turn");
    const vias = [{ city: place("Top", 1), at: top, turnsBack: true }];
    const west = place("West", 0.5, -0.2);

    it("counts a town chosen on the other pass as no night at the pass asked", () => {
      // 2 km west of the way back, so the stop list holds it on both passes.
      const twin = place("Twin", 0.3, 0.18);
      const stopAt = (km: number): Stop => ({
        id: `town-${km}`,
        kind: "town",
        name: "Twin",
        countryCode: "",
        latitude: twin.latitude,
        longitude: twin.longitude,
        km,
        seconds: km * 36,
        altitude: null,
      });
      const stops = [stopAt(30), stopAt(170), stopAt(150)];
      const planned = (nights: number[]) => ({ stops, nights, setAside: [] });
      expect(chosenOnSamePass(planned([0]), turning, vias, twin, 2)).toBe(false);
      expect(chosenOnSamePass(planned([1]), turning, vias, twin, 2)).toBe(true);
      expect(chosenOnSamePass(planned([1]), turning, vias, twin, 1)).toBe(false);
    });

    it("moves a night on the way back up one leg, and leaves one on the way out", () => {
      const nights = [
        { place: place("Out", 0.2), leg: 0 },
        { place: place("Back", 0.5, 0.2), leg: 1 },
      ];
      const next = tripVia(settings(vias, nights), turning, vias, west, [], 9);
      expect(next.vias.map((via) => via.name)).toEqual(["West", "Top"]);
      expect(legs(next)).toEqual([
        ["Out", 0],
        ["West", 0],
        ["Back", 2],
      ]);
    });
  });

  const vias = [viaAt("A", 50)];
  const chosen = { place: place("Chosen", 0.3), leg: 0 };
  const again = { place: place("Chosen", 0.3), leg: 0 };
  const kept = { place: place("Kept", 1.6), leg: 1 };
  const ends = [
    { night: chosen, index: 4 },
    { night: again, index: 4 },
    { night: kept, index: 12 },
  ];

  it("drops every night ending the day at the stop pressed", () => {
    const next = tripVia(settings(vias, [chosen, again, kept]), straight, vias, town, ends, 4);
    expect(legs(next)).toEqual([
      ["Town", 1],
      ["Kept", 2],
    ]);
  });

  it("builds on the settings given, choosing the first route again", () => {
    const current = settings(vias, []);
    const next = tripVia(current, straight, vias, town, [], 0);
    expect(next).toMatchObject({
      from: current.from,
      to: current.to,
      timed: true,
      depart: "2026-12-21T08:00",
      spacing: 75,
      drive: [6, 7],
      leaveAt: ["07:30"],
      route: 0,
    });
  });

  it("drops a night already at the town, so it isn't chosen twice", () => {
    const there = { place: { ...town, id: "again" }, leg: 0 };
    const next = tripVia(settings(vias, [there, kept]), straight, vias, town, [], 9);
    expect(legs(next)).toEqual([
      ["Town", 1],
      ["Kept", 2],
    ]);
  });

  it("gives up where it can't place the town", () => {
    expect(sleepElsewhereTrip(settings(vias, []), { points: [] }, vias, town, [], 0)).toBeNull();
    // The route shows one place to pass of the trip's two.
    const both = { ...settings(vias, []), vias: [place("A", 0.5), place("Lost", 1.5, 3)] };
    expect(sleepElsewhereTrip(both, straight, vias, town, [], 0)).toBeNull();
  });

  it("swaps the pressed stop's nights for one on the route, passing nothing new", () => {
    const near = place("Near", 1, 0.04);
    expect(nightsOnRoute([chosen, again, kept], straight, vias, near, ends, 4, false)).toEqual([
      kept,
      { place: near, leg: 1 },
    ]);
  });

  it("only drops the pressed stop's nights for a town another stop's night stands for", () => {
    const near = place("Near", 1, 0.04);
    expect(nightsOnRoute([chosen, again, kept], straight, vias, near, ends, 4, true)).toEqual([
      kept,
    ]);
  });
});
