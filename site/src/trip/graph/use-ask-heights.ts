import { useStore } from "@/shared/use-store";
import { graphPanelsStore } from "@/trip/graph/graph-panels-store";
import { rowFieldsStore } from "@/trip/stops/row-fields-store";

/** Whether the road's heights are asked: only once Altitude is ticked in the graphs or moved onto
 * the stops' rows, as each place asked counts against the viewer's free Open-Meteo limit. */
export function useAskHeights(): boolean {
  const panels = useStore(graphPanelsStore);
  const rowChoice = useStore(rowFieldsStore);
  return panels.includes("altitude") || rowChoice.row.includes("altitude");
}
