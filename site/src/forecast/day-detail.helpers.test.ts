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
});
