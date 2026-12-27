import { createStoredChoice } from "@/shared/stored-choice";
import { tickedChoice } from "@/shared/ticked-choice";
import {
  DEFAULT_GRAPH_PANELS,
  parseGraphPanels,
  toggleGraphPanel,
} from "@/trip/graph/graph-panels";

/** Which of the graphs show, kept in this browser across trips. */
export const graphPanelsStore = tickedChoice(
  createStoredChoice({
    key: "weather-graph-panels",
    parse: parseGraphPanels,
    format: JSON.stringify,
    empty: DEFAULT_GRAPH_PANELS,
    logEvents: { readFailed: "graph_panels_read_failed", saveFailed: "graph_panels_save_failed" },
  }),
  toggleGraphPanel,
);
