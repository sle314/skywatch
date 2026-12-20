/** What the whole-route panel shows: the chart, or why there is none yet. */
export type GraphPanelState = "chart" | "loading" | "failed" | "noForecast";

/** The message telling why there is no chart, by the panel's state. */
export const GRAPH_NOTES = {
  chart: null,
  loading: "trip.loadingForecast",
  failed: "trip.forecastFailed",
  noForecast: "trip.graphNoForecast",
} as const satisfies Record<GraphPanelState, string | null>;

/** The chart once drawn; else loading while the stops or their forecast are on their way, failed
 * when the forecast is, and otherwise no stop of the trip lies within the forecast's days. */
export function graphPanelState({
  drawn,
  loading,
  failed,
}: {
  drawn: boolean;
  loading: boolean;
  failed: boolean;
}): GraphPanelState {
  if (drawn) return "chart";
  if (failed) return "failed";
  return loading ? "loading" : "noForecast";
}
