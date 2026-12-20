import { describe, expect, it } from "vitest";
import { graphPanelState } from "@/trip/route-tools.helpers";

describe("graphPanelState", () => {
  it("shows the chart once drawn", () => {
    expect(graphPanelState({ drawn: true, loading: true, failed: false })).toBe("chart");
  });

  it("says the forecast is loading while it or the stops are on their way", () => {
    expect(graphPanelState({ drawn: false, loading: true, failed: false })).toBe("loading");
  });

  it("says the forecast failed", () => {
    expect(graphPanelState({ drawn: false, loading: false, failed: true })).toBe("failed");
  });

  it("says there is no forecast yet when the trip lies past it", () => {
    expect(graphPanelState({ drawn: false, loading: false, failed: false })).toBe("noForecast");
  });
});
