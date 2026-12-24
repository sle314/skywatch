import * as L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Translate } from "@/i18n";
import { OSM_COPYRIGHT_URL, OSM_MAX_ZOOM, OSM_TILE_URL, osmTileOptions } from "@/map/osm-tiles";
import {
  type TileHealth,
  type TileOutcome,
  tileHealth,
  withOutcome,
} from "@/map/osm-tiles.helpers";
import { type RouteMapView, routeBounds, routeLines } from "@/trip/route-map.helpers";
import { ROUTE_LINE_LOOKS } from "@/trip/route-map-looks";
import { type MapLoad, useLoadOutcome } from "@/trip/use-route-map";

const FIT_PADDING: L.PointExpression = [24, 24];
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

type Bounds = ReturnType<typeof routeBounds>;

export type MapCanvasText = Translate<"trip.mapZoomIn" | "trip.mapZoomOut"> & {
  markup: (
    key: "trip.mapAttribution",
    values: Record<string, (chunks: string) => string>,
  ) => string;
};

/** The Leaflet map behind the route map: OpenStreetMap's tiles, every route found, framed on
 * opening and on a new search only, so a viewer's pan and zoom stay. Tells `onLoad` it is
 * drawn. */
export function useRouteMapCanvas(
  { found, selected }: RouteMapView,
  onLoad: (outcome: Exclude<MapLoad, "loading">) => void,
  t: MapCanvasText,
) {
  useLoadOutcome(onLoad, "shown");
  // The only HTML handed to Leaflet, all of it ours.
  const attribution = t.markup("trip.mapAttribution", {
    link: (chunks) => `<a href="${OSM_COPYRIGHT_URL}">${chunks}</a>`,
  });
  const zoomInTitle = t("trip.mapZoomIn");
  const zoomOutTitle = t("trip.mapZoomOut");
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  // Leaving the route view for another only hides it, re-making the map on coming back: the
  // view it had then is put back, unless the routes changed meanwhile.
  const framed = useRef<Bounds>(null);
  const keptView = useRef<{ bounds: Bounds; center: L.LatLng; zoom: number } | null>(null);
  const [health, setHealth] = useState<TileHealth>("fine");
  const lines = useMemo(() => routeLines(found, selected), [found, selected]);
  const bounds = useMemo(() => routeBounds(found), [found]);

  // Effects run in this order, so each one after the first finds the map made.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const still = matchMedia(REDUCED_MOTION).matches;
    // On a touch screen one finger scrolls the page past the map, and pinching zooms the page,
    // until the map is tapped, as the wheel does for a mouse.
    const touch = navigator.maxTouchPoints > 0;
    // Leaflet adds layers only once the map has a view, so it gets one at once; the fit below
    // moves it to the routes before any tile is asked for.
    const map = L.map(container, {
      zoomControl: false,
      scrollWheelZoom: false,
      dragging: !touch,
      touchZoom: !touch,
      // Tiles fade in by the clock, which leaves them unseen where it stands still (a test's).
      fadeAnimation: false,
      zoomAnimation: !still,
      inertia: !still,
      // Set before the first fit, which runs ahead of the tile layer: a one-spot route would fit at an endless zoom.
      maxZoom: OSM_MAX_ZOOM,
      center: [0, 0],
      zoom: 2,
    });
    // Leaflet's own credit is an English title and a flag outside the page's messages.
    map.attributionControl.setPrefix(false);
    L.control.zoom({ zoomInTitle, zoomOutTitle, position: "topleft" }).addTo(map);
    // Scrolling the page over the map never zooms it; once the map has focus, the wheel does.
    map.on("focus", () => {
      map.scrollWheelZoom.enable();
      if (!touch) return;
      map.dragging.enable();
      map.touchZoom.enable();
    });
    map.on("blur", () => {
      map.scrollWheelZoom.disable();
      if (!touch) return;
      map.dragging.disable();
      map.touchZoom.disable();
    });
    // Leaflet focuses the map on mousedown and then restores only the window's scroll, but the
    // page scrolls in its own container: focused first without scrolling, Leaflet leaves it.
    // A touch fires mousedown only for a tap, never for a swipe, so a swipe scrolling the page
    // past the map leaves it unfocused.
    const focusFirst = () => container.focus({ preventScroll: true });
    container.addEventListener("mousedown", focusFirst, { capture: true });
    // The panel opens and the window resizes without Leaflet knowing its box changed.
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(container);
    mapRef.current = map;
    return () => {
      resize.disconnect();
      container.removeEventListener("mousedown", focusFirst, { capture: true });
      keptView.current = { bounds: framed.current, center: map.getCenter(), zoom: map.getZoom() };
      map.remove();
      mapRef.current = null;
    };
  }, [zoomInTitle, zoomOutTitle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const kept = keptView.current;
    if (kept && kept.bounds === bounds) map.setView(kept.center, kept.zoom, { animate: false });
    else if (bounds) map.fitBounds(bounds, { padding: FIT_PADDING });
    framed.current = bounds;
  }, [bounds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pending = new Set<HTMLElement>();
    let recent: TileOutcome[] = [];
    const judge = () => setHealth(tileHealth({ pending: pending.size, recent }));
    const settle = (outcome: TileOutcome) => (event: L.TileEvent) => {
      if (!pending.delete(event.tile)) return;
      recent = withOutcome(recent, outcome);
      judge();
    };
    // A tile dropped before it answered, as the view moved on.
    const forget = (event: L.TileEvent) => {
      if (pending.delete(event.tile)) judge();
    };
    const tiles = L.tileLayer(OSM_TILE_URL, osmTileOptions(attribution))
      .on("tileloadstart", (event: L.TileEvent) => pending.add(event.tile))
      .on("tileload", settle("loaded"))
      .on("tileerror", settle("failed"))
      .on("tileabort", forget)
      .on("tileunload", forget)
      .addTo(map);
    return () => {
      tiles.remove();
    };
  }, [attribution]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const drawn = lines.flatMap((line) => {
      const looks = line.selected
        ? [ROUTE_LINE_LOOKS.casing, ROUTE_LINE_LOOKS.selected]
        : [ROUTE_LINE_LOOKS.alternative];
      // Choosing a route stays on its card, so the lines take no pointer.
      return looks.map((look) =>
        L.polyline(line.points, { ...look, interactive: false }).addTo(map),
      );
    });
    return () => {
      for (const line of drawn) line.remove();
    };
  }, [lines]);

  return { containerRef, tilesFailed: health === "failed" };
}
