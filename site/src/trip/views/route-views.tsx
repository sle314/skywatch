import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode, RefObject } from "react";
import { CompareView } from "@/forecast/compare-view";
import { Note } from "@/shared/notes";
import { Button } from "@/shared/ui/button";
import { RouteGraph } from "@/trip/graph/route-graph";
import type { GraphDraw } from "@/trip/graph/route-graph.helpers";
import { RouteMap } from "@/trip/map/route-map";
import type { RouteMapView } from "@/trip/map/route-map.helpers";
import { HighlightPicker } from "@/trip/stops/highlight-picker";
import type { highlightOptions } from "@/trip/stops/highlight-view.helpers";
import type { statusNotes } from "@/trip/views/route-status.helpers";
import {
  StatusArea,
  StatusFailed,
  StatusLoading,
  ViewPanel,
  ViewsArea,
  ViewTab,
  ViewTabList,
  ViewTabs,
} from "@/trip/views/route-views.style";
import { useRouteViews } from "@/trip/views/use-route-views";
import type { Highlight } from "@/weather/highlights";

/** The chosen route's places as Days, Graphs, Map and Compare tabs, the open one in the address,
 * under the Highlight checkboxes (Compare marks nothing); between the tab list and the open tab, a
 * status line saying what still loads or failed. */
export function RouteViews({
  shown,
  highlights,
  status,
  graph,
  graphNoForecast,
  map,
  compare,
  routesRef,
  days,
}: {
  shown: boolean;
  /** The Highlight checkboxes, null when the stops show no weather to colour. */
  highlights: {
    options: ReturnType<typeof highlightOptions>;
    toggle: (type: Highlight) => void;
  } | null;
  status: ReturnType<typeof statusNotes>;
  graph: GraphDraw | null;
  /** Nothing to draw, as the forecast holds none of the trip's days. */
  graphNoForecast: boolean;
  /** Null until routes are found. */
  map: RouteMapView | null;
  /** The route's named towns compared, unsaved; null while they load. */
  compare: ComponentProps<typeof CompareView> | null;
  routesRef: RefObject<HTMLElement | null>;
  /** The Days tab's content: the stop list. */
  days: ReactNode;
}) {
  const t = useTranslations("trip");
  const views = useRouteViews(routesRef, status);
  if (!shown) return null;
  return (
    <ViewsArea ref={views.goneRef}>
      {highlights && <HighlightPicker options={highlights.options} toggle={highlights.toggle} />}
      <ViewTabs value={views.view} onValueChange={views.select}>
        <ViewTabList ref={views.listRef} label={t("views")}>
          <ViewTab value="days">{t("tabDays")}</ViewTab>
          <ViewTab value="graphs">{t("tabGraphs")}</ViewTab>
          <ViewTab value="map">{t("tabMap")}</ViewTab>
          <ViewTab value="compare">{t("tabCompare")}</ViewTab>
        </ViewTabList>
        <StatusArea label={t("routeStatus")}>
          {views.notes.map((note) =>
            note.loading ? (
              <StatusLoading key={note.id}>{note.text}</StatusLoading>
            ) : (
              <StatusFailed key={note.id} message={note.text}>
                {note.retry && (
                  <Button ref={views.goneRef} size="sm" variant="outline" onClick={note.retry}>
                    {t("retry")}
                  </Button>
                )}
              </StatusFailed>
            ),
          )}
        </StatusArea>
        <ViewPanel ref={views.goneRef} value="days">
          {days}
        </ViewPanel>
        <ViewPanel ref={views.goneRef} value="graphs">
          {graph && <RouteGraph draw={graph} />}
          {graphNoForecast && <Note>{t("graphNoForecast")}</Note>}
        </ViewPanel>
        <ViewPanel ref={views.goneRef} value="map">
          {map && <RouteMap map={map} />}
        </ViewPanel>
        <ViewPanel ref={views.goneRef} value="compare">
          {compare && <CompareView {...compare} />}
        </ViewPanel>
      </ViewTabs>
    </ViewsArea>
  );
}
