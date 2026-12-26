import { type RefObject, useRef, useState } from "react";
import type { AdviceText } from "@/trip/departure/departure-advice.helpers";
import {
  type DepartureAdviceTrip,
  useDepartureAdvice,
} from "@/trip/departure/use-departure-advice";
import type { RouteGraphView } from "@/trip/graph/route-graph.helpers";
import { GRAPH_NOTES, graphPanelState } from "@/trip/route-tools.helpers";
import { useFocusHandoff } from "@/trip/use-focus-handoff";

/** The row of tools over the stops: When to leave?, opening its panel, Whole route, opening the
 * chart, and Map, opening the map, each closed until asked for and kept so while this view stays. */
export function useRouteTools(
  {
    advice: trip,
    graph,
    forecast,
    routesRef,
  }: {
    advice: DepartureAdviceTrip | null;
    graph: RouteGraphView | null;
    forecast: { loading: boolean; failed: boolean };
    routesRef: RefObject<HTMLElement | null>;
  },
  t: AdviceText,
) {
  const advice = useDepartureAdvice(trip, t);
  const [graphOpen, setGraphOpen] = useState(false);
  // Closed at first, so no tile is asked of OpenStreetMap until someone wants the map.
  const [mapOpen, setMapOpen] = useState(false);
  const graphState = graphPanelState({ drawn: graph !== null, ...forecast });

  // When the panel closes under the focus (Leave then, the stops reloading, a new forecast day),
  // focus goes back to When to leave?, or to the routes when the button went with them (routes
  // being found again).
  const adviseRef = useRef<HTMLButtonElement>(null);
  const panelRef = useFocusHandoff(() =>
    advice.asked ? null : (adviseRef.current ?? routesRef.current),
  );

  // The map goes under the focus with the routes (a new search): focus goes to Map, or to the
  // routes when Map went with them.
  const mapToggleRef = useRef<HTMLButtonElement>(null);
  const mapPanelRef = useFocusHandoff(() => mapToggleRef.current ?? routesRef.current);

  return {
    advise: {
      ref: adviseRef,
      panelRef,
      expanded: advice.asked,
      // Kept in place while the stops reload, doing nothing, so the row doesn't shift.
      disabled: trip === null,
      press: () => {
        if (trip === null) return;
        if (advice.asked) advice.hide();
        else advice.ask();
      },
    },
    advice: advice.asked ? advice : null,
    graph: {
      open: graphOpen,
      toggle: () => setGraphOpen((open) => !open),
      view: graph,
      note: GRAPH_NOTES[graphState],
      busy: graphState === "loading",
    },
    map: {
      open: mapOpen,
      toggle: () => setMapOpen((open) => !open),
      toggleRef: mapToggleRef,
      panelRef: mapPanelRef,
    },
  };
}
