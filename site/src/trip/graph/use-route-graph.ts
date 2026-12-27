import { useState } from "react";
import { GRAPH_LAYOUT as LAYOUT, type RouteGraphView } from "@/trip/graph/route-graph.helpers";

/** The road's altitude starts folded away, under its own toggle, as the weather comes first. */
export function useRouteGraph(graph: RouteGraphView | null) {
  const [altitudeOn, setAltitudeOn] = useState(false);
  const altitude = altitudeOn ? (graph?.altitude ?? null) : null;
  return {
    canShowAltitude: Boolean(graph?.altitude),
    altitudeOn,
    toggleAltitude: () => setAltitudeOn((on) => !on),
    altitude,
    height: altitude ? LAYOUT.altitude.height : LAYOUT.height,
    label: altitude && graph ? graph.labelWithAltitude(altitude.summary) : (graph?.summary ?? ""),
  };
}
