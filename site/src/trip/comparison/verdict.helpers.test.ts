import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { ColumnReport, TripFigures } from "@/trip/comparison/column-summary.helpers";
import { overallVerdict, verdictSentences } from "@/trip/comparison/verdict.helpers";

const t = createTranslator({ locale: "en", messages });
const HOUR = 3600;

const report = (label: string, over: Partial<TripFigures> | null = {}): ColumnReport => ({
  label,
  loading: false,
  figures: over && {
    weather: 1,
    wetSeconds: 0,
    doorSeconds: 10 * HOUR,
    drivingSeconds: 8 * HOUR,
    days: 1,
    worst: null,
    worstWet: null,
    ...over,
  },
});

const sentences = (reports: Record<string, ColumnReport>) => {
  const verdict = overallVerdict(reports);
  return verdict && verdictSentences(verdict, reports, t);
};

describe("overallVerdict", () => {
  it("puts the weather first, then rain or snow, then door to door, then days", () => {
    const reports = {
      a: report("Trip 1", { weather: 6, doorSeconds: 8 * HOUR }),
      b: report("Trip 2", { weather: 1, doorSeconds: 12 * HOUR }),
    };
    expect(overallVerdict(reports)?.best).toMatchObject({
      key: "b",
      reason: "weather",
      against: "a",
    });
    expect(sentences(reports)).toBe("Trip 2 is best: less bad weather on the way than Trip 1.");
    expect(
      sentences({
        a: report("Trip 1", { wetSeconds: 2 * HOUR }),
        b: report("Trip 2", { doorSeconds: 12 * HOUR }),
      }),
    ).toBe("Trip 2 is best: 2 h 0 min less driving in rain or snow than Trip 1.");
    expect(
      sentences({ a: report("Trip 1", { doorSeconds: 12 * HOUR }), b: report("Trip 2") }),
    ).toBe("Trip 2 is best: about the same weather as Trip 1, and 2 h 0 min quicker door to door.");
    expect(
      overallVerdict({ a: report("Trip 1", { days: 2 }), b: report("Trip 2") })?.best,
    ).toMatchObject({ key: "b", reason: "days", against: "a" });
  });

  it("gives no star to trips about even, naming only those tied for best", () => {
    const even = { a: report("Trip 1", { doorSeconds: 10.5 * HOUR }), b: report("Trip 2") };
    expect(overallVerdict(even)?.best).toBeNull();
    expect(sentences(even)).toBe(
      "No trip is clearly best: Trip 1 and Trip 2 are about even on weather and time.",
    );
    expect(sentences({ ...even, c: report("Trip 3", { weather: 9 }) })).toBe(
      "No trip is clearly best: Trip 1 and Trip 2 are about even on weather and time. Trip 3 is worst: the most bad weather on the way.",
    );
  });

  it("names the worst of three for its weather, with its worst stretch", () => {
    const reports = {
      a: report("Trip 1"),
      b: report("Trip 2", {
        weather: 2,
        doorSeconds: 11.5 * HOUR,
        worst: { kind: "fog", seconds: HOUR, place: "Graz" },
      }),
      c: report("Trip 3", {
        weather: 9,
        wetSeconds: 2 * HOUR,
        worst: { kind: "snow", seconds: 100 * 60, place: "Lyon" },
      }),
    };
    expect(overallVerdict(reports)?.worst).toMatchObject({ key: "c", reason: "weather" });
    expect(sentences(reports)).toBe(
      "Trip 1 is best: less bad weather on the way than Trip 2, the closest. Trip 3 is worst: snow for 1 h 40 min of the drive, starting around Lyon.",
    );
  });

  it("names no trip worst for rain or snow while another, the best too, has more", () => {
    const reports = {
      a: report("Trip 1", { wetSeconds: 2 * HOUR }),
      b: report("Trip 2", { weather: 5 }),
      c: report("Trip 3", { weather: 5, wetSeconds: 40 * 60 }),
    };
    expect(overallVerdict(reports)?.worst).toBeNull();
  });

  it("says what the beaten trip meets when no worse one is named, the wet kind for wet driving", () => {
    const fog = { kind: "fog" as const, seconds: 3 * HOUR, place: "Graz" };
    const rain = { kind: "rain" as const, seconds: 2 * HOUR, place: "Linz" };
    expect(
      sentences({
        a: report("Trip 1"),
        b: report("Trip 2", { weather: 6, worst: fog, worstWet: rain }),
      }),
    ).toBe(
      "Trip 1 is best: less bad weather on the way than Trip 2. Trip 2 meets fog for 3 h 0 min of the drive, starting around Graz.",
    );
    expect(
      sentences({
        a: report("Trip 1"),
        b: report("Trip 2", { wetSeconds: 2 * HOUR, worst: fog, worstWet: rain }),
      }),
    ).toBe(
      "Trip 1 is best: 2 h 0 min less driving in rain or snow than Trip 2. Trip 2 meets rain for 2 h 0 min of the drive, starting around Linz.",
    );
  });

  it("waits for every column, leaves out trips it can't weigh, and needs two it can", () => {
    expect(
      overallVerdict({ a: report("Trip 1"), b: { ...report("Trip 2"), loading: true } }),
    ).toBeNull();
    expect(
      overallVerdict({ a: report("Trip 1"), b: report("Trip 2", { weather: null }) }),
    ).toBeNull();
    const reports = {
      a: report("Trip 1", { weather: 6 }),
      b: report("Trip 2"),
      c: report("Trip 3", null),
    };
    expect(sentences(reports)).toBe(
      "Trip 2 is best: less bad weather on the way than Trip 1. Trip 3 can't be weighed yet: it needs routes, a departure in the forecast and a forecast to the end.",
    );
  });
});
