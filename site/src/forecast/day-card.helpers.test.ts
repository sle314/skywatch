import { describe, expect, it } from "vitest";
import { dayCardView } from "@/forecast/day-card.helpers";
import { parseForecast } from "@/weather/open-meteo.helpers";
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
    expect(view.tags).toEqual({ snow: false, rain: true, storm: false });
    expect(view.periods.map((period) => period.name)).toEqual([
      "day.morning",
      "day.midday",
      "day.afternoon",
      "day.evening",
      "day.night",
    ]);
    expect(view.periods[0]?.condition).toBe("conditions.slightRain");
    expect(view.missing).toEqual([]);
    expect(view).toMatchObject({ marks: [], marked: false });
  });

  it("carries the labels of the hours picked out on the day", () => {
    const first = days[0];
    if (!first) throw new Error("no fixture day");
    const view = dayCardView(first, t, ["Arrive 10:40", "Leave 08:00"]);
    expect(view).toMatchObject({ marks: ["Arrive 10:40", "Leave 08:00"], marked: true });
  });

  it("keeps five columns when periods are missing", () => {
    const first = days[0];
    if (!first) throw new Error("no fixture day");
    const view = dayCardView({ ...first, periods: first.periods.slice(0, 3) }, t);
    expect(view.missing).toEqual(["missing-18", "missing-22"]);
  });
});
