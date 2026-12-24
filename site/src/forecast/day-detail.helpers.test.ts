import { describe, expect, it } from "vitest";
import { dayDetailView } from "@/forecast/day-detail.helpers";
import { parseForecast } from "@/weather/open-meteo.helpers";
import oslo from "../../e2e/fixtures/forecast-oslo.json" with { type: "json" };

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}:${Object.values(values).join("|")}` : key;

describe("dayDetailView", () => {
  const [snowy] = parseForecast(oslo)?.days ?? [];
  if (!snowy) throw new Error("no fixture day");
  const view = dayDetailView(snowy, t);

  it("sums up the day and flags what stands out", () => {
    expect(view.date).toBe("December 19, 2026");
    const total = view.summaries.find((summary) => summary.key === "total");
    expect(total).toMatchObject({ value: "day.millimetres:14.4", highlight: true });
    expect(view.summaries.find((summary) => summary.key === "uv")?.highlight).toBe(false);
  });

  it("lists every hour with its warnings", () => {
    expect(view.hours).toHaveLength(24);
    const noon = view.hours[12];
    expect(noon?.time).toBe("12:00");
    expect(noon?.strongGusts).toBe("detail.gustsValue:55");
    expect(noon?.notableUv?.tone).toBe("moderate");
    expect(view.hours[0]?.notableUv).toBeNull();
  });

  it("shows a missing chance of rain as unknown, and the day's highest of those known", () => {
    const withChances = (chance: (hour: number) => number | null) =>
      dayDetailView(
        {
          ...snowy,
          hours: snowy.hours.map((hour) => ({
            ...hour,
            precipitationProbability: chance(hour.hour),
          })),
        },
        t,
      );
    const unknown = withChances(() => null);
    expect(unknown.hours[0]?.chance).toEqual({ text: "day.chanceUnknown", level: "none" });
    expect(unknown.summaries.find((summary) => summary.key === "chance")).toMatchObject({
      value: "day.chanceUnknown",
      highlight: false,
    });
    const partly = withChances((hour) => (hour < 12 ? 60 : null));
    expect(partly.summaries.find((summary) => summary.key === "chance")).toMatchObject({
      value: "day.percent:60",
      highlight: true,
    });
  });

  it("marks nothing without marks", () => {
    expect(view.hours.some((hour) => hour.marked || hour.scrollTarget)).toBe(false);
    expect(view.scrollHour).toBeNull();
  });

  it("marks the asked hours only, and scrolls to the first", () => {
    const marked = dayDetailView(snowy, t, [
      { date: snowy.date, hour: 18, label: "Leave 18:00", tag: "Leave 18:00" },
      { date: snowy.date, hour: 10, label: "Arrive 10:40", tag: "Arrive 10:40" },
      { date: snowy.date, hour: 10, label: "Leave 11:00", tag: "Leave 11:00" },
    ]);
    const picked = marked.hours.filter((hour) => hour.marked);
    expect(picked.map((hour) => [hour.hour, hour.mark])).toEqual([
      [10, "Arrive 10:40, Leave 11:00"],
      [18, "Leave 18:00"],
    ]);
    expect(marked.hours.filter((hour) => hour.scrollTarget).map((hour) => hour.hour)).toEqual([10]);
    expect(marked.scrollHour).toBe(10);
  });

  it("marks no hour for a mark on an hour the day lacks", () => {
    const marked = dayDetailView(snowy, t, [
      { date: snowy.date, hour: 24, label: "Arrive", tag: "Arrive" },
    ]);
    expect(marked.hours.some((hour) => hour.marked || hour.scrollTarget)).toBe(false);
  });
});
