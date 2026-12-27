import { useTranslations } from "next-intl";
import type { ComponentProps, RefCallback, RefObject } from "react";
import type { CityListDraft } from "@/cities/city-lists";
import { AdvicePanel } from "@/trip/departure/departure-advice";
import type { DepartureAdviceTrip } from "@/trip/departure/use-departure-advice";
import { RouteGraph } from "@/trip/graph/route-graph";
import type { GraphDraw } from "@/trip/graph/route-graph.helpers";
import { RouteMap } from "@/trip/map/route-map";
import type { RouteMapView } from "@/trip/map/route-map.helpers";
import { RoutePicker } from "@/trip/route-picker";
import {
  AdviseButton,
  GraphNote,
  GraphPanel,
  GraphToggle,
  MapToggle,
  ToolsActions,
  ToolsArea,
  ToolsRow,
} from "@/trip/route-tools.style";
import { SaveRouteList } from "@/trip/save-list/save-route-list";
import { HighlightPicker } from "@/trip/stops/highlight-picker";
import type { highlightOptions } from "@/trip/stops/highlight-view.helpers";
import { useRouteTools } from "@/trip/use-route-tools";
import type { Highlight } from "@/weather/highlights";

const ADVICE_ID = "route-advice";
const GRAPH_ID = "route-graph";
const MAP_ID = "route-map";

/** The routes to choose from, and once they are found, the tools beside them: When to leave?,
 * Save as city list, Graphs and Map, each kept in place while the stops reload; under the row the
 * Highlight checkboxes over the graphs and the map that mark the weather they tick, then the
 * advice, the graphs and the map, full width, the graphs and map only while there are routes to
 * draw. */
export function RouteTools({
  highlights,
  routes,
  advice,
  graph,
  map,
  forecast,
  list,
  routesRef,
  actionsRef,
}: {
  /** The Highlight checkboxes, null when the stops show no weather to colour. */
  highlights: {
    options: ReturnType<typeof highlightOptions>;
    toggle: (type: Highlight) => void;
  } | null;
  routes: Omit<ComponentProps<typeof RoutePicker>, "ref">;
  advice: DepartureAdviceTrip | null;
  graph: GraphDraw | null;
  /** Null until routes are found. */
  map: RouteMapView | null;
  /** The routes, stops or forecast on the way, or the forecast failed. */
  forecast: { loading: boolean; failed: boolean };
  list: CityListDraft | null;
  routesRef: RefObject<HTMLElement | null>;
  /** The tools beside the routes, which go with them. */
  actionsRef: RefCallback<HTMLElement>;
}) {
  const t = useTranslations();
  const tools = useRouteTools({ advice, graph, forecast, routesRef }, t);
  return (
    <ToolsArea>
      <ToolsRow>
        <RoutePicker ref={routesRef} {...routes} />
        {routes.found && (
          <ToolsActions ref={actionsRef}>
            <AdviseButton
              ref={tools.advise.ref}
              expanded={tools.advise.expanded}
              controls={ADVICE_ID}
              disabled={tools.advise.disabled}
              onClick={tools.advise.press}
            >
              {t("trip.adviseButton")}
            </AdviseButton>
            <SaveRouteList draft={list} />
            <GraphToggle
              expanded={tools.graph.open}
              controls={GRAPH_ID}
              onClick={tools.graph.toggle}
            >
              {t("trip.wholeRoute")}
            </GraphToggle>
            <MapToggle
              ref={tools.map.toggleRef}
              expanded={tools.map.open}
              controls={MAP_ID}
              onClick={tools.map.toggle}
            >
              {t("trip.mapButton")}
            </MapToggle>
          </ToolsActions>
        )}
      </ToolsRow>
      {highlights && <HighlightPicker options={highlights.options} toggle={highlights.toggle} />}
      {tools.advice && (
        <AdvicePanel ref={tools.advise.panelRef} id={ADVICE_ID} advice={tools.advice} />
      )}
      {routes.found && tools.graph.open && (
        <GraphPanel id={GRAPH_ID}>
          {tools.graph.draw && <RouteGraph draw={tools.graph.draw} />}
          <GraphNote busy={tools.graph.busy}>{tools.graph.note && t(tools.graph.note)}</GraphNote>
        </GraphPanel>
      )}
      {routes.found && tools.map.open && map && (
        <RouteMap ref={tools.map.panelRef} id={MAP_ID} map={map} />
      )}
    </ToolsArea>
  );
}
