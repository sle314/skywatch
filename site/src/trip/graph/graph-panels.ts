import { GRAPH_PANELS, type GraphPanel } from "@/trip/graph/graph-layout.helpers";

/** Temperature and rain at first; the road's altitude only when asked for. */
export const DEFAULT_GRAPH_PANELS: readonly GraphPanel[] = ["temperature", "rain"];

const isPanel = (value: unknown): value is GraphPanel =>
  (GRAPH_PANELS as readonly unknown[]).includes(value);

/** The panels kept in storage, in drawing order; the default for nothing kept or text that isn't
 * a list of panels. */
export function parseGraphPanels(text: string | null): readonly GraphPanel[] {
  if (text === null) return DEFAULT_GRAPH_PANELS;
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value) || !value.every(isPanel)) return DEFAULT_GRAPH_PANELS;
    return GRAPH_PANELS.filter((panel) => value.includes(panel));
  } catch {
    return DEFAULT_GRAPH_PANELS;
  }
}

/** `panels` with `panel` ticked on or off, in drawing order. */
export const toggleGraphPanel = (panels: readonly GraphPanel[], panel: GraphPanel) =>
  GRAPH_PANELS.filter((each) => (each === panel ? !panels.includes(each) : panels.includes(each)));
