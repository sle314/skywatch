import { describe, expect, it, vi } from "vitest";
import {
  departureInstant,
  holdsTrip,
  nextFullHour,
  parsePlace,
  parseTrip,
  placeParam,
  restoredQuery,
  SPACING_KM,
  tripQuery,
} from "@/trip/trip-url";

const zagreb = {
  id: "45.81444-15.97798",
  name: "Zagreb",
  country: "Croatia",
  latitude: 45.81444,
  longitude: 15.97798,
};
const lisbon = {
  id: "38.71667--9.13333",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.71667,
  longitude: -9.13333,
};

describe("places in the address", () => {
  it("round-trips a place", () => {
    expect(placeParam(zagreb)).toBe("Zagreb,Croatia,45.81444,15.97798");
    expect(parsePlace(placeParam(lisbon))).toEqual(lisbon);
  });

  it("reads the numbers from the end, so names may hold commas", () => {
    expect(parsePlace("Washington, D.C.,United States,38.9,-77.04")).toMatchObject({
      name: "Washington, D.C.",
      country: "United States",
    });
    expect(parsePlace("Nowhere,,1,2")).toMatchObject({ name: "Nowhere", country: "" });
  });

  it("rejects what isn't a place", () => {
    expect(parsePlace(null)).toBeNull();
    expect(parsePlace("Zagreb")).toBeNull();
    expect(parsePlace("Zagreb,Croatia,north,15")).toBeNull();
    expect(parsePlace("Zagreb,Croatia,95,15")).toBeNull();
    expect(parsePlace("Zagreb,Croatia,45,190")).toBeNull();
    expect(parsePlace("Zagreb,Croatia,,15")).toBeNull();
    expect(parsePlace(",Croatia,45,15")).toBeNull();
  });
});

describe("parseTrip and tripQuery", () => {
  it("round-trips the settings, leaving defaults out", () => {
    const settings = {
      from: zagreb,
      via: null,
      to: lisbon,
      timed: true,
      depart: "2026-12-20T08:00",
      spacing: 75,
      route: 1,
    };
    const query = tripQuery(settings);
    expect(query).toBe(
      "from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333" +
        "&depart=2026-12-20T08%3A00&spacing=75&route=1",
    );
    expect(parseTrip(new URLSearchParams(query))).toEqual(settings);
    expect(
      tripQuery({ ...settings, from: null, to: null, depart: null, spacing: 50, route: 0 }),
    ).toBe("");
  });

  it("falls back to defaults for missing or odd values", () => {
    expect(parseTrip(new URLSearchParams())).toEqual({
      from: null,
      via: null,
      to: null,
      timed: true,
      depart: null,
      spacing: SPACING_KM.default,
      route: 0,
    });
    const odd = parseTrip(new URLSearchParams("spacing=1000&route=-1&depart=tomorrow"));
    expect(odd).toMatchObject({ spacing: SPACING_KM.max, route: 0, depart: null });
    expect(parseTrip(new URLSearchParams("depart=2026-12-20T25:00")).depart).toBeNull();
    expect(parseTrip(new URLSearchParams("spacing=60")).spacing).toBe(50);
    expect(parseTrip(new URLSearchParams("spacing=5")).spacing).toBe(SPACING_KM.min);
  });

  it("reads depart=none as a trip without a departure, and writes it back", () => {
    const untimed = parseTrip(new URLSearchParams("depart=none&spacing=100"));
    expect(untimed).toMatchObject({ timed: false, depart: null, spacing: 100 });
    expect(tripQuery(untimed)).toBe("depart=none&spacing=100");
    // A departure still held, as Find pins one, is left out.
    expect(tripQuery({ ...untimed, depart: "2026-12-20T08:00" })).toBe("depart=none&spacing=100");
  });

  it("keeps reading a link without depart as leaving at the next full hour", () => {
    expect(parseTrip(new URLSearchParams("spacing=100"))).toMatchObject({
      timed: true,
      depart: null,
    });
  });
});

describe("departure", () => {
  it("defaults to the next full hour, local time", () => {
    expect(nextFullHour(new Date(2026, 11, 19, 9, 10))).toBe("2026-12-19T10:00");
    expect(nextFullHour(new Date(2026, 11, 31, 23, 0))).toBe("2027-01-01T00:00");
  });

  it("gives an hour still ahead on the night the clocks go back", () => {
    // Zagreb goes from 03:00 summer time back to 02:00 at 01:00 UTC, so "02:00" reads as the
    // first pass: from 02:30 summer time that is gone, and 03:00 is next.
    vi.stubEnv("TZ", "Europe/Zagreb");
    try {
      const firstPass = new Date(Date.UTC(2026, 9, 25, 0, 30));
      const next = nextFullHour(firstPass);
      expect(next).toBe("2026-10-25T03:00");
      expect(departureInstant(next)).toBeGreaterThan(firstPass.getTime());
      expect(nextFullHour(new Date(Date.UTC(2026, 9, 24, 23, 30)))).toBe("2026-10-25T02:00");
      expect(nextFullHour(new Date(Date.UTC(2026, 9, 25, 1, 30)))).toBe("2026-10-25T03:00");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("reads local wall time as an instant", () => {
    expect(departureInstant("2026-12-19T10:00")).toBe(new Date(2026, 11, 19, 10, 0).getTime());
    expect(departureInstant("2026-12-19")).toBeNull();
    expect(departureInstant("2026-13-45T10:00")).toBeNull();
  });

  it("lets a time in the hour the clocks skip stand, moved on by that hour", () => {
    // Zagreb skips from 02:00 to 03:00 winter time at 01:00 UTC on 29 March 2026.
    vi.stubEnv("TZ", "Europe/Zagreb");
    try {
      // 02:30 is read as 03:30 summer time, 01:30 UTC.
      expect(departureInstant("2026-03-29T02:30")).toBe(Date.UTC(2026, 2, 29, 1, 30));
      expect(parseTrip(new URLSearchParams("depart=2026-03-29T02:30")).depart).toBe(
        "2026-03-29T02:30",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("accepts the 29th of February only in a leap year", () => {
    expect(departureInstant("2028-02-29T10:00")).toBe(new Date(2028, 1, 29, 10).getTime());
    expect(departureInstant("2026-02-29T10:00")).toBeNull();
  });

  it("refuses a date or time that would roll over to another", () => {
    expect(departureInstant("2026-02-31T10:00")).toBeNull();
    expect(departureInstant("2026-02-28T24:00")).toBeNull();
    expect(departureInstant("2026-02-28T10:60")).toBeNull();
    expect(parseTrip(new URLSearchParams("depart=2026-02-31T10:00")).depart).toBeNull();
    expect(parseTrip(new URLSearchParams("depart=2026-02-28T24:00")).depart).toBeNull();
  });
});

describe("a kept trip", () => {
  const kept = `from=${encodeURIComponent(placeParam(zagreb))}&to=${encodeURIComponent(placeParam(lisbon))}`;
  const now = new Date(2026, 11, 19, 9, 0).getTime();

  it("drops a departure already past, so the trip leaves at the next hour", () => {
    const restored = restoredQuery(`${kept}&depart=2026-12-19T08%3A00&spacing=100`, now);
    expect(parseTrip(new URLSearchParams(restored))).toMatchObject({
      from: zagreb,
      to: lisbon,
      depart: null,
      spacing: 100,
    });
    expect(
      parseTrip(new URLSearchParams(restoredQuery(`${kept}&depart=2026-12-19T09%3A00`, now)))
        .depart,
    ).toBeNull();
  });

  it("keeps a departure still ahead", () => {
    const restored = restoredQuery(`${kept}&depart=2026-12-19T10%3A00&route=1`, now);
    expect(parseTrip(new URLSearchParams(restored))).toMatchObject({
      depart: "2026-12-19T10:00",
      route: 1,
    });
  });

  it("stays without a departure", () => {
    const restored = restoredQuery(`${kept}&depart=none`, now);
    expect(restored).toContain("depart=none");
    expect(parseTrip(new URLSearchParams(restored))).toMatchObject({ timed: false, depart: null });
  });

  it("is a trip only when it names a place", () => {
    expect(holdsTrip(parseTrip(new URLSearchParams(kept)))).toBe(true);
    expect(holdsTrip(parseTrip(new URLSearchParams("spacing=100")))).toBe(false);
  });
});
