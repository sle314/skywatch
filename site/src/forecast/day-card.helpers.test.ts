import { describe, expect, it } from "vitest";
import { dayCardView } from "@/forecast/day-card.helpers";
import { parseForecast } from "@/weather/open-meteo.helpers";
import type { HourForecast } from "@/weather/types";
import lisbon from "../../e2e/fixtures/forecast-lisbon.json" with { type: "json" };

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}:${Object.values(values).join("|")}` : key;
const days = parseForecast(lisbon)?.days ?? [];

describe("dayCardView", () => {
  it("names the five periods and tags a rainy day", () => {
    const rainy = days[1];
    if (!rainy) throw new Error("no fixture day");
    const view = dayCardView(rainy, t);
    expect(view.weekday).toBe("Sun");
    expect(view.tags).toEqual({
      snow: false,
      rain: true,
      storm: false,
      ice: false,
      hail: false,
      wind: true,
    });
    expect(view.periods.map((period) => period.name)).toEqual([
      "day.morning",
      "day.midday",
      "day.afternoon",
      "day.evening",
      "day.night",
    ]);
    expect(view.periods[0]?.condition).toBe("conditions.slightRain");
    expect([view.missingBefore, view.missingAfter]).toEqual([[], []]);
    expect(view).toMatchObject({ marks: [], marked: false });
  });

  it("carries the labels of the hours picked out on the day", () => {
    const first = days[0];
    if (!first) throw new Error("no fixture day");
    const view = dayCardView(first, t, ["Arrive 10:40", "Leave 08:00"]);
    expect(view).toMatchObject({ marks: ["Arrive 10:40", "Leave 08:00"], marked: true });
  });

  it("tags ice, hail and strong wind from any of the day's hours", () => {
    const first = days[0];
    if (!first) throw new Error("no fixture day");
    const calm = dayCardView(first, t);
    expect(calm.tags).toMatchObject({ ice: false, hail: false, wind: false });
    // 03:00 is none of the five periods.
    const withHour = (change: Partial<HourForecast>) => ({
      ...first,
      hours: first.hours.map((hour) => (hour.hour === 3 ? { ...hour, ...change } : hour)),
    });
    const wild = dayCardView(withHour({ code: 66, windSpeed: 20, windGusts: 75 }), t);
    expect(wild.tags).toMatchObject({ ice: true, hail: false, wind: true, rain: calm.tags.rain });
    const hail = dayCardView(withHour({ code: 96 }), t);
    expect(hail.tags).toMatchObject({ ice: false, hail: true, storm: calm.tags.storm });
  });

  it("tags from the periods when the day has no hours", () => {
    const first = days[0];
    const morning = first?.periods[0];
    if (!first || !morning) throw new Error("no fixture day");
    const rest = first.periods.slice(1);
    const view = dayCardView(
      { ...first, hours: [], periods: [{ ...morning, code: 66 }, ...rest] },
      t,
    );
    expect(view.tags).toMatchObject({ ice: true });
  });

  it("shows a period's missing chance of rain as unknown", () => {
    const first = days[0];
    const morning = first?.periods[0];
    if (!first || !morning) throw new Error("no fixture day");
    const view = dayCardView(
      { ...first, periods: [{ ...morning, precipitationProbability: null }] },
      t,
    );
    expect(view.periods[0]?.chance).toEqual({ text: "day.chanceUnknown", level: "none" });
  });

  it("keeps each period in its own column when the first or last are missing", () => {
    const first = days[0];
    if (!first) throw new Error("no fixture day");
    const view = dayCardView({ ...first, periods: first.periods.slice(0, 3) }, t);
    expect(view.missingAfter).toEqual(["missing-18", "missing-22"]);
    const late = dayCardView({ ...first, periods: first.periods.slice(1) }, t);
    expect([late.missingBefore, late.missingAfter]).toEqual([["missing-6"], []]);
  });
});
