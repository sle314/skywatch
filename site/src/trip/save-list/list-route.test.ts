import { describe, expect, it } from "vitest";
import { checkedRoute, MAX_ROUTE_ADDRESS, readRoute } from "@/trip/save-list/list-route";

const ZAGREB = "Zagreb,Croatia,45.81444,15.97798";
const LISBON = "Lisbon,Portugal,38.71667,-9.13333";
const address = `from=${ZAGREB}&to=${LISBON}`;
const written = new URLSearchParams({ from: ZAGREB, to: LISBON }).toString();

describe("checkedRoute", () => {
  it("keeps the address as the route view writes it, unknown keys and defaults left out", () => {
    const route = checkedRoute({
      address: `${address}&spacing=50&route=0&zoom=3`,
      stamp: "1sc85yo",
    });
    expect(route).toEqual({ address: written, stamp: "1sc85yo" });
  });

  it("keeps every setting the address holds", () => {
    const full = `${address}&via=Milan,Italy,45.46,9.19&depart=2026-12-20T08:00&spacing=75&route=1&drive=4,8&night=Lyon,France,45.76,4.83,2&leave=,07:00`;
    const route = checkedRoute({ address: full, stamp: "a" });
    const params = new URLSearchParams(route?.address);
    expect(params.get("via")).toBe("Milan,Italy,45.46,9.19");
    expect(params.get("spacing")).toBe("75");
    expect(params.get("route")).toBe("1");
    expect(params.get("drive")).toBe("4,8");
    expect(params.get("night")).toBe("Lyon,France,45.76,4.83,2");
    expect(params.get("leave")).toBe(",07:00");
    expect(params.get("depart")).toBe("2026-12-20T08:00");
  });

  it("refuses an address without both ends", () => {
    expect(checkedRoute({ address: `from=${ZAGREB}`, stamp: "a" })).toBeNull();
    expect(checkedRoute({ address: "", stamp: "a" })).toBeNull();
  });

  it(`refuses an address past ${MAX_ROUTE_ADDRESS} characters, as given or once written`, () => {
    const padded = `${address}&x=${"a".repeat(MAX_ROUTE_ADDRESS)}`;
    expect(checkedRoute({ address: padded, stamp: "a" })).toBeNull();
    // Under the limit as typed, but percent-encoded nine characters to each.
    const longName = `${"語".repeat(Math.floor(MAX_ROUTE_ADDRESS / 2))},Japan,35,139`;
    const wide = `${address}&via=${longName}`;
    expect(wide.length).toBeLessThan(MAX_ROUTE_ADDRESS);
    expect(checkedRoute({ address: wide, stamp: "a" })).toBeNull();
  });

  it("refuses what isn't settings: a non-string address, a bad stamp, no object", () => {
    expect(checkedRoute({ address: 3, stamp: "a" })).toBeNull();
    expect(checkedRoute({ address, stamp: "" })).toBeNull();
    expect(checkedRoute({ address, stamp: "ABC" })).toBeNull();
    expect(checkedRoute({ address, stamp: "a".repeat(17) })).toBeNull();
    expect(checkedRoute({ address })).toBeNull();
    expect(checkedRoute(null)).toBeNull();
    expect(checkedRoute(address)).toBeNull();
  });

  it("keeps the known ticks in their order, dropping unknown ones, and none as none", () => {
    expect(checkedRoute({ address, stamp: "a", highlights: ["fog", "lava", "rain", 3] })).toEqual({
      address: written,
      stamp: "a",
      highlights: ["rain", "fog"],
    });
    expect(checkedRoute({ address, stamp: "a", highlights: ["lava"] })).toEqual({
      address: written,
      stamp: "a",
      highlights: [],
    });
    expect(checkedRoute({ address, stamp: "a", highlights: [] })).toEqual({
      address: written,
      stamp: "a",
      highlights: [],
    });
    expect(checkedRoute({ address, stamp: "a", highlights: "rain" })).toEqual({
      address: written,
      stamp: "a",
    });
  });

  it("drops anything else in the object", () => {
    expect(checkedRoute({ address, stamp: "a", owner: "x" })).toEqual({
      address: written,
      stamp: "a",
    });
  });
});

describe("readRoute", () => {
  it("reads exactly what a save would take", () => {
    const values: unknown[] = [
      { address, stamp: "a" },
      { address, stamp: "a", highlights: ["snow"] },
      { address: `from=${ZAGREB}`, stamp: "a" },
      { address, stamp: "A" },
      { address: 1, stamp: "a" },
      null,
      undefined,
      "text",
    ];
    for (const value of values) expect(readRoute(value)).toEqual(checkedRoute(value) ?? undefined);
  });
});
