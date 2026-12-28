import { type RefCallback, useCallback, useMemo, useState } from "react";
import type { Translate } from "@/i18n";
import { useStore } from "@/shared/use-store";
import {
  FULL_FRAME,
  GRAPH_PANELS,
  type GraphPanel,
  graphWidth,
} from "@/trip/graph/graph-layout.helpers";
import { graphPanelsStore } from "@/trip/graph/graph-panels-store";
import type { GraphDraw } from "@/trip/graph/route-graph.helpers";

const PANEL_LABELS = {
  temperature: "trip.graphTemperature",
  rain: "trip.graphRain",
  altitude: "trip.graphAltitude",
} as const satisfies Record<GraphPanel, string>;

export type RouteGraphText = Translate<(typeof PANEL_LABELS)[GraphPanel]>;

/** The graphs drawn as wide as their box, so they fill it at any screen size, with the panels
 * ticked; ticking Altitude asks the road's heights, its panel showing once they are in. */
export function useRouteGraph(draw: GraphDraw, t: RouteGraphText) {
  const panels = useStore(graphPanelsStore);
  const [width, setWidth] = useState(FULL_FRAME.width);
  const measure = useCallback<RefCallback<HTMLElement>>((box) => {
    if (!box) return;
    const update = () => {
      const remPixels = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      setWidth(graphWidth(box.clientWidth, remPixels || 16));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const graph = useMemo(() => draw({ width, panels }), [draw, width, panels]);
  return {
    graph,
    measure,
    drawn: Boolean(graph && (graph.temperature || graph.rain || graph.altitude)),
    options: GRAPH_PANELS.map((panel) => ({
      panel,
      label: t(PANEL_LABELS[panel]),
      checked: panels.includes(panel),
    })),
    toggle: graphPanelsStore.toggle,
  };
}
