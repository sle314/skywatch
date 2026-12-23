import { describe, expect, it, vi } from "vitest";
import {
  departureInstant,
  departureInWindow,
  departureWindow,
  driveHoursOf,
  holdsTrip,
  MAX_VIAS,
  nextFullHour,
  parsePlace,
  parseTrip,
  placeParam,
  restoredQuery,
  routePoints,
  SPACING_KM,
  TRIP_PARAMS,
  type TripSettings,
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

describe("places to pass in the address", () => {
  const oslo = {
    ...zagreb,
    id: "59.91-10.75",
    name: "Oslo",
    country: "Norway",
    latitude: 59.91,
    longitude: 10.75,
  };
  const vias = (query: string) => parseTrip(new URLSearchParams(query)).vias;

  it("reads an old link's one via as a list of one", () => {
    expect(vias(`via=${encodeURIComponent(placeParam(oslo))}`)).toEqual([oslo]);
  });

  it("writes one via per place to pass, in order, and reads them back so", () => {
    const settings = { ...parseTrip(new URLSearchParams()), vias: [oslo, lisbon, oslo] };
    const query = tripQuery(settings);
    expect(query.match(/via=/g)).toHaveLength(3);
    expect(vias(query)).toEqual([oslo, lisbon, oslo]);
  });

  it("skips one that isn't a place, and keeps only the first MAX_VIAS", () => {
    expect(vias(`via=Nowhere&via=${encodeURIComponent(placeParam(oslo))}`)).toEqual([oslo]);
    const many = Array.from(
      { length: MAX_VIAS + 2 },
      (_, index) => `via=Town ${index},FR,45,${index}`,
    );
    const kept = vias(many.join("&"));
    expect(kept).toHaveLength(48);
    expect(kept.at(-1)?.name).toBe("Town 47");
  });
});

describe("routePoints", () => {
  it("runs from the start through the via place to the destination", () => {
    expect(routePoints({ from: zagreb, vias: [], to: lisbon })).toEqual([zagreb, lisbon]);
    expect(routePoints({ from: zagreb, vias: [lisbon], to: zagreb })).toEqual([
      zagreb,
      lisbon,
      zagreb,
    ]);
  });

  it("is null until both a start and a destination are set", () => {
    expect(routePoints({ from: zagreb, vias: [lisbon], to: null })).toBeNull();
    expect(routePoints({ from: null, vias: [], to: lisbon })).toBeNull();
  });
});

describe("parseTrip and tripQuery", () => {
  it("round-trips the settings, leaving defaults out", () => {
    const settings = {
      from: zagreb,
      vias: [],
      to: lisbon,
      timed: true,
      depart: "2026-12-20T08:00",
      spacing: 75,
      route: 1,
      drive: [4, 8.5, 3],
      nights: [],
      leaveAt: [],
    };
    const query = tripQuery(settings);
    expect(query).toBe(
      "from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333" +
        "&depart=2026-12-20T08%3A00&spacing=75&route=1&drive=4%2C8.5%2C3",
    );
    expect(parseTrip(new URLSearchParams(query))).toEqual(settings);
    expect(
      tripQuery({
        ...settings,
        from: null,
        to: null,
        depart: null,
        spacing: 50,
        route: 0,
        drive: [],
      }),
    ).toBe("");
  });

  it("writes exactly the keys TRIP_PARAMS names", () => {
    const night = { place: lisbon, leg: 0 };
    const everything = {
      from: zagreb,
      vias: [lisbon],
      to: zagreb,
      timed: true,
      depart: "2026-12-20T08:00",
      spacing: 75,
      route: 1,
      drive: [4, 8],
      nights: [night, { ...night, leg: 1 }],
      leaveAt: ["06:00"],
    };
    const keys = new Set(new URLSearchParams(tripQuery(everything)).keys());
    expect([...keys].sort()).toEqual([...TRIP_PARAMS].sort());
  });

  it("falls back to defaults for missing or odd values", () => {
    expect(parseTrip(new URLSearchParams())).toEqual({
      from: null,
      vias: [],
      to: null,
      timed: true,
      depart: null,
      spacing: SPACING_KM.default,
      route: 0,
      drive: [],
      nights: [],
      leaveAt: [],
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

  it("reads each later day's leaving time by day number, blank or odd entries as the departure's", () => {
    expect(parseTrip(new URLSearchParams("leave=,06:00")).leaveAt).toEqual([null, "06:00"]);
    expect(parseTrip(new URLSearchParams("leave=24:00,7:00,x,23:59")).leaveAt).toEqual([
      null,
      null,
      null,
      "23:59",
    ]);
    expect(parseTrip(new URLSearchParams("leave=")).leaveAt).toEqual([]);
    // Days 2 to 14: a 14th entry, day 15's, is dropped.
    const fourteen = Array.from({ length: 14 }, () => "06:00").join(",");
    expect(parseTrip(new URLSearchParams(`leave=${fourteen}`)).leaveAt).toHaveLength(13);
  });

  it("writes the leaving times as they are, without trailing blanks", () => {
    const base = parseTrip(new URLSearchParams("depart=2026-12-20T08:00"));
    const leave = (settings: Partial<TripSettings>) =>
      new URLSearchParams(tripQuery({ ...base, ...settings })).get("leave");
    expect(leave({ leaveAt: [null, "06:00", null, null] })).toBe(",06:00");
    expect(leave({ leaveAt: [null, null] })).toBeNull();
    // A day's own time the departure has moved onto stays its own, to stay when it moves off.
    expect(leave({ leaveAt: ["08:00", "06:00", "08:00"] })).toBe("08:00,06:00,08:00");
    expect(leave({ timed: false, leaveAt: ["08:00"] })).toBe("08:00");
  });

  it("reads the hours driven each day, dropping entries that aren't a day's driving", () => {
    expect(parseTrip(new URLSearchParams("drive=4,8,3")).drive).toEqual([4, 8, 3]);
    expect(parseTrip(new URLSearchParams("drive=4%2C8%2C3")).drive).toEqual([4, 8, 3]);
    // Too short, too long, not on a half hour, blank, not a number.
    expect(parseTrip(new URLSearchParams("drive=0,4,16.5,7.25,,x,16,0.5")).drive).toEqual([
      4, 16, 0.5,
    ]);
    expect(parseTrip(new URLSearchParams("drive=")).drive).toEqual([]);
    const many = Array.from({ length: 20 }, (_, day) => 1 + day / 2).join(",");
    expect(parseTrip(new URLSearchParams(`drive=${many}`)).drive).toHaveLength(14);
    expect(tripQuery({ ...parseTrip(new URLSearchParams("drive=4.5")) })).toBe("drive=4.5");
  });

  it("reads one day's hours, or null when they aren't a day's driving", () => {
    expect(["4", " 8.5 ", "16", "0.5"].map(driveHoursOf)).toEqual([4, 8.5, 16, 0.5]);
    expect(["", "0", "16.5", "7.25", "x"].map(driveHoursOf)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("reads the nights chosen, in the order given, with the pass on the way back", () => {
    const lyon = {
      ...zagreb,
      id: "45.76-4.83",
      name: "Lyon",
      country: "France",
      latitude: 45.76,
      longitude: 4.83,
    };
    const nights = [
      { place: lyon, leg: 0 },
      { place: lisbon, leg: 1 },
      { place: zagreb, leg: 0 },
    ];
    const query = tripQuery({ ...parseTrip(new URLSearchParams()), nights });
    expect(query).toBe(
      "night=Lyon%2CFrance%2C45.76%2C4.83&night=Lisbon%2CPortugal%2C38.71667%2C-9.13333%2C2" +
        "&night=Zagreb%2CCroatia%2C45.81444%2C15.97798",
    );
    expect(parseTrip(new URLSearchParams(query)).nights).toEqual(nights);
  });

  it("reads a night's field as its leg plus one, and writes it only past the first leg", () => {
    const read = (query: string) => parseTrip(new URLSearchParams(query)).nights[0]?.leg;
    // An address from before many stops on the way: ",2" was the way back from the one.
    expect(read("night=Lyon,France,45.76,4.83,2")).toBe(1);
    expect(read("night=Lyon,France,45.76,4.83,4")).toBe(3);
    const lyon = { ...zagreb, name: "Lyon", country: "France", latitude: 45.76, longitude: 4.83 };
    const written = (leg: number) =>
      tripQuery({ ...parseTrip(new URLSearchParams()), nights: [{ place: lyon, leg }] });
    expect(written(3)).toBe("night=Lyon%2CFrance%2C45.76%2C4.83%2C4");
    expect(written(0)).toBe("night=Lyon%2CFrance%2C45.76%2C4.83");
  });

  it("drops a night that isn't a place, and reads any field but a whole number from 2 as leg 0", () => {
    const read = (query: string) => parseTrip(new URLSearchParams(query)).nights;
    expect(read("night=Lyon&night=Lyon,France,95,4.83&night=")).toEqual([]);
    for (const field of ["0", "1", "2.5", "-3", "back", ""]) {
      expect(read(`night=Lyon,France,45.76,4.83,${field}`)).toEqual([
        { place: expect.objectContaining({ name: "Lyon", latitude: 45.76 }), leg: 0 },
      ]);
    }
    // A name with a comma is still read as one, not as a place with a field after it.
    expect(read("night=Saint,Lyon,France,45.76,4.83")).toEqual([
      { place: expect.objectContaining({ name: "Saint,Lyon", country: "France" }), leg: 0 },
    ]);
  });

  it("keeps at most a night for each day the address keeps", () => {
    const many = Array.from({ length: 20 }, (_, index) => `night=Town ${index},FR,45,${index}`);
    const nights = parseTrip(new URLSearchParams(many.join("&"))).nights;
    expect(nights).toHaveLength(14);
    expect(nights[13]?.place.name).toBe("Town 13");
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
    // Judged on the year itself: 1004 is a leap year, 1100 is not.
    expect(departureInstant("1004-02-29T10:00")).not.toBeNull();
    expect(departureInstant("1100-02-29T10:00")).toBeNull();
  });

  it("refuses a year before 1000, which Date or the trip's day count misreads", () => {
    for (const early of [
      "0000-12-20T10:00",
      "0002-12-20T10:00",
      "0099-12-31T23:45",
      "0202-12-20T10:00",
      "0999-12-31T23:45",
    ]) {
      expect(departureInstant(early)).toBeNull();
    }
    expect(parseTrip(new URLSearchParams("depart=0202-12-20T10:00")).depart).toBeNull();
    expect(new Date(departureInstant("1000-01-01T00:00") ?? Number.NaN).getFullYear()).toBe(1000);
  });

  it("refuses a year after 9998, whose trip would run into year 10000", () => {
    expect(departureInstant("9999-01-01T10:00")).toBeNull();
    expect(departureInstant("9999-12-31T22:00")).toBeNull();
    expect(parseTrip(new URLSearchParams("depart=9999-12-31T22:00")).depart).toBeNull();
    expect(new Date(departureInstant("9998-12-31T22:00") ?? Number.NaN).getFullYear()).toBe(9998);
  });

  it("refuses a date or time that would roll over to another", () => {
    expect(departureInstant("2026-02-31T10:00")).toBeNull();
    expect(departureInstant("2026-02-28T24:00")).toBeNull();
    expect(departureInstant("2026-02-28T10:60")).toBeNull();
    expect(parseTrip(new URLSearchParams("depart=2026-02-31T10:00")).depart).toBeNull();
    expect(parseTrip(new URLSearchParams("depart=2026-02-28T24:00")).depart).toBeNull();
  });
});

describe("the departures a typed time is taken from", () => {
  const WINDOW = { min: "2026-12-19T00:00", max: "2027-01-04T00:00" };

  it("runs over the hours the forecast holds, in local wall time", () => {
    // The forecast runs from 00:00 UTC on now's UTC day to 23:00 UTC on its sixteenth.
    vi.stubEnv("TZ", "Europe/Zagreb");
    try {
      expect(departureWindow(new Date("2026-12-19T08:00:00Z"))).toEqual({
        min: "2026-12-19T01:00",
        max: "2027-01-04T00:00",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("starts with the forecast's day, not the viewer's, where the two differ", () => {
    // 20:00 on the 19th in New York is already the 20th in UTC, whose forecast starts at 19:00
    // local: that morning has none.
    vi.stubEnv("TZ", "America/New_York");
    try {
      const window = departureWindow(new Date("2026-12-20T01:00:00Z"));
      expect(window).toEqual({ min: "2026-12-19T19:00", max: "2027-01-04T18:00" });
      expect(departureInWindow("2026-12-19T08:00", window)).toBe(false);
      expect(departureInWindow("2026-12-19T19:00", window)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("takes a time within it, both edges included", () => {
    expect(departureInWindow(WINDOW.min, WINDOW)).toBe(true);
    expect(departureInWindow(WINDOW.max, WINDOW)).toBe(true);
    expect(departureInWindow("2026-12-25T10:15", WINDOW)).toBe(true);
  });

  it("refuses a time a minute outside it, or none at all", () => {
    expect(departureInWindow("2026-12-18T23:59", WINDOW)).toBe(false);
    expect(departureInWindow("2027-01-04T00:01", WINDOW)).toBe(false);
    expect(departureInWindow("", WINDOW)).toBe(false);
    expect(departureInWindow(null, WINDOW)).toBe(false);
    expect(departureInWindow("0002-12-20T10:00", WINDOW)).toBe(false);
    expect(departureInWindow("2026-02-31T10:00", WINDOW)).toBe(false);
    expect(departureInWindow("2026-12-32T10:00", WINDOW)).toBe(false);
  });
});

describe("a kept trip", () => {
  const kept = `from=${encodeURIComponent(placeParam(zagreb))}&to=${encodeURIComponent(placeParam(lisbon))}`;
  const now = new Date(2026, 11, 19, 9, 0).getTime();

  it("drops a departure before the forecast's first hour, so the trip leaves at the next hour", () => {
    const restored = restoredQuery(`${kept}&depart=2026-12-18T08%3A00&spacing=100`, now);
    expect(parseTrip(new URLSearchParams(restored))).toMatchObject({
      from: zagreb,
      to: lisbon,
      depart: null,
      spacing: 100,
    });
  });

  it("keeps a trip under way since the forecast's first hour, as the departure field does", () => {
    const restored = restoredQuery(`${kept}&depart=2026-12-19T08%3A00`, now);
    expect(parseTrip(new URLSearchParams(restored)).depart).toBe("2026-12-19T08:00");
  });

  it("drops a departure past the forecast's last hour", () => {
    const restored = restoredQuery(`${kept}&depart=2027-02-01T10%3A00`, now);
    expect(parseTrip(new URLSearchParams(restored)).depart).toBeNull();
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

  it("keeps each later day's leaving time, with or without its departure", () => {
    const leave = "&leave=%2C06%3A00";
    const ahead = restoredQuery(`${kept}&depart=2026-12-19T10%3A00${leave}`, now);
    expect(parseTrip(new URLSearchParams(ahead)).leaveAt).toEqual([null, "06:00"]);
    const dropped = restoredQuery(`${kept}&depart=2026-12-18T08%3A00${leave}`, now);
    expect(parseTrip(new URLSearchParams(dropped))).toMatchObject({
      depart: null,
      leaveAt: [null, "06:00"],
    });
  });

  it("keeps the nights chosen", () => {
    const restored = restoredQuery(`${kept}&night=Lyon%2CFrance%2C45.76%2C4.83%2C2`, now);
    expect(parseTrip(new URLSearchParams(restored)).nights).toEqual([
      { place: expect.objectContaining({ name: "Lyon" }), leg: 1 },
    ]);
  });

  it("is a trip only when it names a place", () => {
    expect(holdsTrip(parseTrip(new URLSearchParams(kept)))).toBe(true);
    expect(holdsTrip(parseTrip(new URLSearchParams("spacing=100")))).toBe(false);
  });
});
