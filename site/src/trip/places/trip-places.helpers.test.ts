import { describe, expect, it } from "vitest";
import { MAX_VIAS } from "@/trip/address/trip-url";
import {
  draftPlaces,
  keyedPlaces,
  movedVia,
  placeText,
  samePlaces,
  sameSpot,
  swappedPlaces,
  viasFull,
  viaWarning,
  withoutVia,
  withVia,
  withViaReplaced,
} from "@/trip/places/trip-places.helpers";

const place = (name: string) => ({ id: name, name, country: "", latitude: 0, longitude: 0 });
const [zagreb, oslo, lyon, lisbon] = ["Zagreb", "Oslo", "Lyon", "Lisbon"].map(place);
const trip = { from: zagreb ?? null, vias: [], to: lisbon ?? null };

describe("the form's places to pass", () => {
  it("keys each place to pass from a counter, keeping the places as given", () => {
    const draft = keyedPlaces({ ...trip, vias: [oslo, lyon].filter((c) => c !== undefined) }, 3);
    expect(draft.vias.map((via) => via.key)).toEqual(["via-3", "via-4"]);
    expect(draft.next).toBe(5);
    expect(draftPlaces(draft)).toEqual({ ...trip, vias: [oslo, lyon] });
  });

  it("adds a place last, and the same place twice under two keys", () => {
    const start = keyedPlaces(trip, 1);
    const twice = oslo ? withVia(withVia(start, oslo), oslo) : start;
    expect(twice.vias.map((via) => [via.key, via.city.name])).toEqual([
      ["via-1", "Oslo"],
      ["via-2", "Oslo"],
    ]);
    const second = withoutVia(twice, "via-1");
    expect(second.vias.map((via) => via.key)).toEqual(["via-2"]);
    expect(draftPlaces(second).vias).toEqual([oslo]);
  });

  it("replaces a place to pass where it is, keeping its key", () => {
    const draft = keyedPlaces({ ...trip, vias: [oslo, lyon].filter((c) => c !== undefined) }, 1);
    const replaced = withViaReplaced(draft, "via-1", place("Bern"));
    expect(replaced.vias.map((via) => via.key)).toEqual(["via-1", "via-2"]);
    expect(draftPlaces(replaced).vias.map((city) => city.name)).toEqual(["Bern", "Lyon"]);
  });

  it("adds no place past the most a trip can pass", () => {
    const most = Array.from({ length: MAX_VIAS }, (_, index) => place(`Town ${index}`));
    const full = keyedPlaces({ ...trip, vias: most }, 1);
    expect(viasFull(full.vias.length)).toBe(true);
    expect(viasFull(full.vias.length - 1)).toBe(false);
    const extra = place("Extra");
    expect(withVia(full, extra)).toBe(full);
    expect(withVia(withoutVia(full, "via-1"), extra).vias.at(-1)?.city).toBe(extra);
  });

  it("swaps the ends and reverses the places to pass, twice giving the draft back", () => {
    const draft = keyedPlaces({ ...trip, vias: [oslo, lyon].filter((c) => c !== undefined) }, 1);
    const swapped = swappedPlaces(draft);
    expect(draftPlaces(swapped)).toEqual({ from: lisbon, vias: [lyon, oslo], to: zagreb });
    expect(swapped.vias.map((via) => via.key)).toEqual(["via-2", "via-1"]);
    expect(swappedPlaces(swapped)).toEqual(draft);
  });

  it("moves a place to pass one place either way, and leaves it at either end", () => {
    const three = keyedPlaces(
      { ...trip, vias: [zagreb, oslo, lyon].filter((c) => c !== undefined) },
      1,
    );
    const names = (draft: typeof three) => draftPlaces(draft).vias.map((via) => via.name);
    expect(names(movedVia(three, "via-3", -1))).toEqual(["Zagreb", "Lyon", "Oslo"]);
    expect(names(movedVia(three, "via-1", 1))).toEqual(["Oslo", "Zagreb", "Lyon"]);
    expect(movedVia(three, "via-1", -1)).toBe(three);
    expect(movedVia(three, "via-3", 1)).toBe(three);
    expect(movedVia(three, "via-9", 1)).toBe(three);
  });

  it("warns past 5 places to pass", () => {
    expect(viaWarning(5)).toBe(false);
    expect(viaWarning(6)).toBe(true);
  });
});

describe("sameSpot and samePlaces", () => {
  const zagreb = { id: "z", name: "Zagreb", country: "Croatia", latitude: 45.81, longitude: 15.98 };
  const renamed = { ...zagreb, id: "other", name: "Agram" };
  const split = { ...zagreb, longitude: 16.44 };

  it("compares places by where they are, not their names", () => {
    expect(sameSpot(zagreb, renamed)).toBe(true);
    expect(sameSpot(zagreb, split)).toBe(false);
    expect(sameSpot(null, null)).toBe(true);
    expect(sameSpot(zagreb, null)).toBe(false);
  });

  it("needs the start, the stop on the way and the end all at the same spots", () => {
    const trip = { from: zagreb, vias: [], to: split };
    expect(samePlaces(trip, { from: renamed, vias: [], to: { ...split } })).toBe(true);
    expect(samePlaces(trip, { ...trip, vias: [zagreb] })).toBe(false);
    const both = { ...trip, vias: [zagreb, split] };
    expect(samePlaces(both, { ...both, vias: [renamed, split] })).toBe(true);
    expect(samePlaces(both, { ...both, vias: [split, zagreb] })).toBe(false);
    expect(samePlaces(trip, { ...trip, to: zagreb })).toBe(false);
  });
});

describe("placeText", () => {
  it("adds the country when there is one", () => {
    const place = { id: "", name: "Zagreb", country: "Croatia", latitude: 0, longitude: 0 };
    expect(placeText(place)).toBe("Zagreb, Croatia");
    expect(placeText({ ...place, country: "" })).toBe("Zagreb");
  });
});
