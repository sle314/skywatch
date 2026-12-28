import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { foldedSummary, tripSummary } from "@/trip/settings/trip-summary.helpers";
import type { City } from "@/weather/types";

const t = createTranslator({ locale: "en", messages });

const place = (name: string): City => ({ id: name, name, country: "", latitude: 0, longitude: 0 });

const trip = {
  from: place("Zagreb"),
  vias: [],
  to: place("Lisbon"),
  timed: true,
  drive: [] as number[],
  spacing: 50,
};
// Sat, Dec 19 2026, 10:00 in Zagreb.
const departure = Date.UTC(2026, 11, 19, 9);

describe("tripSummary", () => {
  it("tells the places, departure, driving and spacing in one line", () => {
    expect(tripSummary(trip, departure, 0, t, "Europe/Zagreb")).toBe(
      "Zagreb → Lisbon · Sat, Dec 19, 10:00 · Non-stop · a town every 50 km",
    );
  });

  it("names the places to pass between the ends, in order", () => {
    expect(
      tripSummary({ ...trip, vias: [place("Milan")] }, departure, 0, t, "Europe/Zagreb"),
    ).toMatch(/^Zagreb → Milan → Lisbon · /);
    const two = { ...trip, vias: [place("Lyon"), place("Milan")] };
    expect(tripSummary(two, departure, 0, t, "Europe/Zagreb")).toMatch(
      /^Zagreb → Lyon → Milan → Lisbon · /,
    );
  });

  it("tells the departure in the time zone given", () => {
    // The next full hour, unpinned, is told as any other departure.
    const nextHour = Date.UTC(2026, 11, 19, 23);
    expect(tripSummary(trip, nextHour, 0, t, "Europe/Zagreb")).toContain("Sun, Dec 20, 00:00");
    expect(tripSummary(trip, nextHour, 0, t, "UTC")).toContain("Sat, Dec 19, 23:00");
  });

  it("says when there is no departure time", () => {
    expect(tripSummary({ ...trip, timed: false }, departure, 0, t, "Europe/Zagreb")).toBe(
      "Zagreb → Lisbon · No departure time · Non-stop · a town every 50 km",
    );
  });

  it("tells the hours driven each day, the last for every later day", () => {
    const drive = (hours: number[]) =>
      tripSummary({ ...trip, drive: hours }, departure, 0, t, "Europe/Zagreb").split(" · ")[2];
    expect(drive([8])).toBe("8 h a day");
    expect(drive([4, 8])).toBe("4 h, then 8 h a day");
    expect(drive([4, 6, 8])).toBe("4 h, 6 h, then 8 h a day");
    expect(drive([4.5])).toBe("4.5 h a day");
  });

  it("leads the driving with the chosen nights, so a trip with nights alone isn't non-stop", () => {
    const drive = (hours: number[], nights: number) =>
      tripSummary({ ...trip, drive: hours }, departure, nights, t, "Europe/Zagreb").split(" · ")[2];
    expect(drive([], 2)).toBe("2 nights chosen, otherwise non-stop");
    expect(drive([8], 1)).toBe("1 night chosen, otherwise 8 h a day");
  });

  it("tells a spacing other than the default", () => {
    expect(tripSummary({ ...trip, spacing: 100 }, departure, 0, t, "Europe/Zagreb")).toMatch(
      / · a town every 100 km$/,
    );
  });
});

describe("foldedSummary", () => {
  it("says when the form holds places not searched yet", () => {
    expect(foldedSummary("Zagreb → Lisbon", false, t)).toBe("Zagreb → Lisbon");
    expect(foldedSummary("Zagreb → Lisbon", true, t)).toBe(
      "Zagreb → Lisbon · changes not searched yet",
    );
  });
});
