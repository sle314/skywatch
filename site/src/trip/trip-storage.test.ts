import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearTrip,
  holdUnsearched,
  keptPlaces,
  loadPicked,
  loadTrip,
  namesPlace,
  placesQuery,
  queryToRestore,
  restoredAddress,
  returnsToKeptTrip,
  savePicked,
  saveTrip,
  shownTrip,
  stillRestoring,
  type TripStorage,
  type TripStores,
} from "@/trip/trip-storage";
import { parseTrip } from "@/trip/trip-url";

const query =
  "from=Zagreb%2CCroatia%2C45.81444%2C15.97798&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333";
const night = "night=Lyon%2CFrance%2C45.76%2C4.83";

function memoryStorage(): TripStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

const stores = (): TripStores => ({ tab: memoryStorage(), browser: memoryStorage() });

const refusing: TripStorage = {
  getItem: () => {
    throw new DOMException("The operation is insecure.", "SecurityError");
  },
  setItem: () => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  },
  removeItem: () => {
    throw new DOMException("The operation is insecure.", "SecurityError");
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the kept trip", () => {
  it("comes back as it was saved, in the tab and the browser, until cleared", () => {
    const kept = stores();
    expect(loadTrip(kept.tab)).toBeNull();
    saveTrip(kept, query);
    expect(loadTrip(kept.tab)).toBe(query);
    expect(loadTrip(kept.browser)).toBe(query);
    clearTrip(kept);
    expect(loadTrip(kept.tab)).toBeNull();
    expect(loadTrip(kept.browser)).toBeNull();
  });

  it("is nothing when what is stored names no place", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.setItem("weather-trip", "{not a query}");
    expect(loadTrip(storage)).toBeNull();
    expect(warn).toHaveBeenCalledWith("stored_value_unreadable", { key: "weather-trip" });
  });

  it("is nothing when the browser blocks or refuses storage", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(loadTrip(null)).toBeNull();
    expect(() => saveTrip({ tab: null, browser: null }, query)).not.toThrow();
    expect(loadTrip(refusing)).toBeNull();
    const browser = memoryStorage();
    expect(() => saveTrip({ tab: refusing, browser }, query)).not.toThrow();
    expect(loadTrip(browser)).toBe(query);
    expect(() => clearTrip({ tab: refusing, browser: refusing })).not.toThrow();
    expect(warn).toHaveBeenCalledWith("trip_save_failed", {
      error: "The quota has been exceeded.",
    });
  });
});

describe("an address with no place", () => {
  const now = new Date(2026, 11, 19, 9, 0).getTime();
  const address = (text: string) => new URLSearchParams(text);

  it("gets the kept trip back, a departure before the forecast's first hour dropped", () => {
    const kept = stores();
    saveTrip(kept, `${query}&depart=2026-12-18T08%3A00`);
    const restored = queryToRestore(address("spacing=100"), kept, now);
    expect(restored).not.toBeNull();
    expect(parseTrip(new URLSearchParams(restored ?? ""))).toMatchObject({
      from: { name: "Zagreb" },
      to: { name: "Lisbon" },
      depart: null,
    });
  });

  it("counts nights alone as naming no place, so the kept trip comes back with its own", () => {
    const kept = stores();
    saveTrip(kept, `${query}&night=Bordeaux%2CFrance%2C44.84%2C-0.58`);
    expect(namesPlace(address(night))).toBe(false);
    const restored = queryToRestore(address(night), kept, now);
    expect(parseTrip(new URLSearchParams(restored ?? "")).nights).toEqual([
      { place: expect.objectContaining({ name: "Bordeaux" }), leg: 0 },
    ]);
  });

  it("stays as it is when nothing is kept", () => {
    expect(queryToRestore(address(""), stores(), now)).toBeNull();
  });

  it("gets this tab's trip before the one another tab kept last", () => {
    const tabTrip =
      "from=Rome%2CItaly%2C41.89193%2C12.51133&to=Lisbon%2CPortugal%2C38.71667%2C-9.13333";
    const kept = { tab: memoryStorage(), browser: memoryStorage() };
    kept.tab.setItem("weather-trip", tabTrip);
    kept.browser.setItem("weather-trip", query);
    expect(queryToRestore(address(""), kept, now)).toBe(tabTrip);
  });

  it("gets the browser's trip in a new tab or visit, or when the tab's can't be read", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const kept = { tab: memoryStorage(), browser: memoryStorage() };
    kept.browser.setItem("weather-trip", query);
    expect(queryToRestore(address(""), kept, now)).toBe(query);
    kept.tab.setItem("weather-trip", "{not a query}");
    expect(queryToRestore(address(""), kept, now)).toBe(query);
    expect(queryToRestore(address(""), { tab: null, browser: kept.browser }, now)).toBe(query);
  });

  it("is never replaced once it names a place, even one that can't be read", () => {
    const kept = stores();
    saveTrip(kept, query);
    expect(queryToRestore(address("to=Rome%2CItaly%2C41.89193%2C12.51133"), kept, now)).toBeNull();
    expect(queryToRestore(address("from=nowhere"), kept, now)).toBeNull();
    expect(namesPlace(address("via=nowhere"))).toBe(true);
    expect(namesPlace(address("spacing=200"))).toBe(false);
  });
});

describe("an address changing within a showing of the route view", () => {
  it("gets the kept trip back when it stops naming a place", () => {
    expect(returnsToKeptTrip(true, false, false)).toBe(true);
  });

  it("doesn't when New trip emptied it", () => {
    expect(returnsToKeptTrip(true, false, true)).toBe(false);
  });

  it("doesn't between two addresses with no place, or once it names one", () => {
    expect(returnsToKeptTrip(false, false, false)).toBe(false);
    expect(returnsToKeptTrip(false, true, false)).toBe(false);
    expect(returnsToKeptTrip(true, true, false)).toBe(false);
  });
});

describe("shownTrip", () => {
  const empty = parseTrip(new URLSearchParams());

  it("is the kept trip while it comes back, whatever the address", () => {
    expect(shownTrip(query, empty)).toBe(query);
    expect(
      shownTrip(query, parseTrip(new URLSearchParams("from=Oslo%2CNorway%2C59.9%2C10.7"))),
    ).toBe(query);
  });

  it("is the address's trip otherwise, and null when it names none", () => {
    expect(shownTrip(null, parseTrip(new URLSearchParams(query)))).toBe(query);
    expect(shownTrip(null, empty)).toBeNull();
  });
});

describe("stillRestoring", () => {
  it("keeps the trip coming back while the address names no place", () => {
    expect(stillRestoring(query, new URLSearchParams())).toBe(query);
    expect(stillRestoring(query, new URLSearchParams("spacing=200"))).toBe(query);
    expect(stillRestoring(null, new URLSearchParams())).toBeNull();
  });

  it("drops it once the address names a place, even one that can't be read", () => {
    expect(stillRestoring(query, new URLSearchParams(query))).toBeNull();
    expect(stillRestoring(query, new URLSearchParams("from=nowhere"))).toBeNull();
  });

  it("drops a trip coming back without places once the address shows it", () => {
    expect(stillRestoring("spacing=100", new URLSearchParams("spacing=100"))).toBeNull();
    expect(stillRestoring("spacing=100", new URLSearchParams())).toBe("spacing=100");
    expect(stillRestoring("", new URLSearchParams())).toBeNull();
  });

  it("drops a trip coming back once the address shows it, nights and all", () => {
    const trip = `${query}&${night}`;
    expect(stillRestoring(trip, new URLSearchParams(night))).toBe(trip);
    expect(
      stillRestoring(`spacing=100&${night}`, new URLSearchParams(`spacing=100&${night}`)),
    ).toBeNull();
  });
});

describe("holdUnsearched", () => {
  const trip = `${query}&depart=2026-12-22T12%3A00&spacing=100&route=1`;

  it("brings the trip back whole when this page holds its routes", () => {
    const holds = vi.fn(() => true);
    expect(holdUnsearched(trip, holds)).toEqual({ query: trip, waiting: null });
    expect(holds).toHaveBeenCalledWith([
      expect.objectContaining({ name: "Zagreb" }),
      expect.objectContaining({ name: "Lisbon" }),
    ]);
  });

  it("holds the places back for Find routes otherwise, keeping the rest", () => {
    const { query: rest, waiting } = holdUnsearched(trip, () => false);
    expect(rest).toBe("depart=2026-12-22T12%3A00&spacing=100");
    expect(waiting).toMatchObject({
      from: { name: "Zagreb" },
      vias: [],
      to: { name: "Lisbon" },
      route: 1,
      nights: [],
    });
  });

  it("holds the nights back with the places, and keeps them when the trip comes back whole", () => {
    const withNight = `${trip}&${night}`;
    const { query: rest, waiting } = holdUnsearched(withNight, () => false);
    expect(rest).toBe("depart=2026-12-22T12%3A00&spacing=100");
    expect(waiting?.nights).toEqual([{ place: expect.objectContaining({ name: "Lyon" }), leg: 0 }]);
    expect(holdUnsearched(withNight, () => true)).toEqual({ query: withNight, waiting: null });
  });

  it("holds every place to pass back, in order, as an old one-via query does", () => {
    const vias = "via=Oslo%2CNorway%2C59.91%2C10.75&via=Lyon%2CFrance%2C45.76%2C4.83";
    const { query: rest, waiting } = holdUnsearched(`${query}&${vias}`, () => false);
    expect(rest).toBe("");
    expect(waiting?.vias.map((via) => via.name)).toEqual(["Oslo", "Lyon"]);
    const old = holdUnsearched(`${query}&via=Oslo%2CNorway%2C59.91%2C10.75`, () => false);
    expect(old.waiting?.vias.map((via) => via.name)).toEqual(["Oslo"]);
  });

  it("brings back a trip with no route to search whole", () => {
    const start = "from=Zagreb%2CCroatia%2C45.81444%2C15.97798";
    expect(holdUnsearched(start, () => false)).toEqual({ query: start, waiting: null });
  });
});

describe("the places picked but not searched", () => {
  const shown = parseTrip(new URLSearchParams(query));
  const picked = {
    ...shown,
    to: parseTrip(new URLSearchParams("to=Porto%2CPortugal%2C41.15%2C-8.61")).to,
  };

  it("come back over the same places shown, until forgotten", () => {
    const storage = memoryStorage();
    savePicked(storage, { shown: placesQuery(shown), draft: placesQuery(picked) });
    const kept = keptPlaces(loadPicked(storage), shown);
    expect(kept?.to?.name).toBe("Porto");
    expect(kept?.from?.name).toBe("Zagreb");
    savePicked(storage, null);
    expect(loadPicked(storage)).toBeNull();
  });

  it("keep the places to pass picked, in order", () => {
    const oslo = parseTrip(new URLSearchParams("to=Oslo%2CNorway%2C59.91%2C10.75")).to;
    const lyon = parseTrip(new URLSearchParams("to=Lyon%2CFrance%2C45.76%2C4.83")).to;
    const vias = [oslo, lyon].filter((city) => city !== null);
    const stored = { shown: placesQuery(shown), draft: placesQuery({ ...shown, vias }) };
    expect(keptPlaces(stored, shown)?.vias.map((via) => via.name)).toEqual(["Oslo", "Lyon"]);
  });

  it("are ignored over another trip shown", () => {
    const stored = { shown: placesQuery(shown), draft: placesQuery(picked) };
    expect(keptPlaces(stored, { from: null, vias: [], to: null })).toBeNull();
    expect(keptPlaces(null, shown)).toBeNull();
  });

  it("are nothing when what is stored can't be read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.setItem("weather-trip-places", "[1]");
    expect(loadPicked(storage)).toBeNull();
    expect(warn).toHaveBeenCalledWith("stored_value_unreadable", { key: "weather-trip-places" });
    storage.setItem("weather-trip-places", "{not json");
    expect(loadPicked(storage)).toBeNull();
    expect(warn).toHaveBeenCalledWith("trip_places_load_failed", expect.anything());
  });

  it("are only lost when the browser refuses storage", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(loadPicked(null)).toBeNull();
    expect(loadPicked(refusing)).toBeNull();
    expect(() => savePicked(refusing, { shown: "", draft: query })).not.toThrow();
    expect(warn).toHaveBeenCalledWith("trip_places_save_failed", {
      error: "The quota has been exceeded.",
    });
  });
});

describe("restoredAddress", () => {
  const current = (text: string) => new URLSearchParams(text);

  it("keeps a failed sign-in's error after the kept trip", () => {
    expect(restoredAddress("/", "from=A", current("error=OAuthCallbackError"))).toBe(
      "/?from=A&error=OAuthCallbackError",
    );
  });

  it("drops the current address's own trip keys for the kept trip's", () => {
    expect(restoredAddress("/", query, current("spacing=200"))).toBe(`/?${query}`);
  });

  it("keeps the other keys with an empty kept query", () => {
    expect(restoredAddress("/", "", current("error=Configuration"))).toBe("/?error=Configuration");
  });

  it("is the kept address alone when nothing else is in the address", () => {
    expect(restoredAddress("/", "from=A", current(""))).toBe("/?from=A");
    expect(restoredAddress("/", "", current(""))).toBe("/");
  });

  it("keeps every value of a repeated key", () => {
    expect(restoredAddress("/", "from=A", current("tag=x&tag=y"))).toBe("/?from=A&tag=x&tag=y");
  });
});
