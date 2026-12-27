import { describe, expect, it } from "vitest";
import {
  DEFAULT_GRAPH_PANELS,
  parseGraphPanels,
  toggleGraphPanel,
} from "@/trip/graph/graph-panels";

describe("graph panels", () => {
  it("keeps the panels in drawing order, temperature and rain until chosen otherwise", () => {
    expect(parseGraphPanels(null)).toBe(DEFAULT_GRAPH_PANELS);
    expect(parseGraphPanels('["altitude","temperature"]')).toEqual(["temperature", "altitude"]);
    expect(parseGraphPanels('["wind"]')).toBe(DEFAULT_GRAPH_PANELS);
    expect(parseGraphPanels("{")).toBe(DEFAULT_GRAPH_PANELS);
    expect(toggleGraphPanel(DEFAULT_GRAPH_PANELS, "altitude")).toEqual([
      "temperature",
      "rain",
      "altitude",
    ]);
    expect(toggleGraphPanel(DEFAULT_GRAPH_PANELS, "temperature")).toEqual(["rain"]);
  });
});
