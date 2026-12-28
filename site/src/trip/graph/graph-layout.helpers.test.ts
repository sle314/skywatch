import { describe, expect, it } from "vitest";
import {
  GRAPH_LAYOUT,
  graphLayout,
  graphWidth,
  MIN_GRAPH_WIDTH,
} from "@/trip/graph/graph-layout.helpers";

describe("graphLayout", () => {
  it("stacks the panels shown in order, the towns under the last, across the width given", () => {
    const layout = graphLayout({ width: 1200, panels: ["altitude", "rain"] });
    expect(layout.temperature).toBeNull();
    expect(layout.rain?.top).toBe(GRAPH_LAYOUT.temperature?.top);
    expect(layout.altitude?.top).toBeGreaterThan(layout.rain?.bottom ?? 0);
    expect(layout.town.tickFrom).toBe(layout.altitude?.bottom);
    expect(layout.bandY + layout.bandHeight).toBe(layout.altitude?.bottom);
    expect(layout.right).toBe(1188);
    expect(graphWidth(1200, 16)).toBe(1000);
    expect(graphWidth(1200, 32)).toBe(MIN_GRAPH_WIDTH);
    expect(graphWidth(300, 16)).toBe(MIN_GRAPH_WIDTH);
  });
});
