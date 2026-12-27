import * as L from "leaflet";
import { type FocusEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Translate } from "@/i18n";
import { OSM_COPYRIGHT_URL, OSM_MAX_ZOOM, OSM_TILE_URL, osmTileOptions } from "@/map/osm-tiles";
import {
  type TileHealth,
  type TileOutcome,
  tileHealth,
  withOutcome,
} from "@/map/osm-tiles.helpers";
import {
  PIN_PIXELS,
  pinSize,
  type RouteMapView,
  routeBounds,
  routeLines,
  type ShownPin,
} from "@/trip/map/route-map.helpers";
import { ROUTE_LINE_LOOKS } from "@/trip/map/route-map-looks";
import { type MapLoad, useLoadOutcome } from "@/trip/map/use-route-map";
import { stopRowId } from "@/trip/stops/stop-rows.helpers";

const FIT_PADDING: L.PointExpression = [24, 24];
/** How far inside the map's edge a pin reached by Tab is brought. */
const FOCUS_PADDING: L.PointExpression = [40, 40];
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** The view the map last had, for the search it showed. Outside the component, as the map is
 * made again both when the route view shows again and when its tab opens again, and either way
 * comes back as it was unless a new search came meanwhile. */
let keptView: { found: RouteMapView["found"]; center: L.LatLng; zoom: number } | null = null;

export type MapCanvasText = Translate<"trip.mapZoomIn" | "trip.mapZoomOut"> & {
  markup: (
    key: "trip.mapAttribution",
    values: Record<string, (chunks: string) => string>,
  ) => string;
};

/** The Leaflet map behind the route map: OpenStreetMap's tiles, every route found, framed on
 * opening and on a new search only, so a viewer's pan and zoom stay, and an empty marker per
 * stop for its pin to be drawn into. Tells `onLoad` it is drawn. */
export function useRouteMapCanvas(
  { found, selected, stops, pins, watchKey, openTown }: RouteMapView,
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
  const framed = useRef<RouteMapView["found"] | null>(null);
  // The pin whose forecast it opened, which gets the focus back once the forecast closes.
  const openedFrom = useRef<string | null>(null);
  const [health, setHealth] = useState<TileHealth>("fine");
  const [zoom, setZoom] = useState<number | null>(null);
  // The pin with the focus, or whose forecast it went into, shows at any zoom: hidden, it would
  // drop the focus, and the forecast couldn't hand it back on closing.
  const [keptId, setKeptId] = useState<string | null>(null);
  // Each stop's marker by its pin's id, with the element the pin's portal renders into.
  const [markers, setMarkers] = useState<
    ReadonlyMap<string, { marker: L.Marker; element: HTMLElement }>
  >(new Map());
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
    // Leaflet counts only its container's own focus, so a focused pin would turn its keys and
    // the wheel off: focus anywhere inside counts here.
    const focusIn = () => map.fire("focus");
    const focusOut = (event: globalThis.FocusEvent) => {
      if (!(event.relatedTarget instanceof Node && container.contains(event.relatedTarget))) {
        map.fire("blur");
      }
    };
    // Firefox and Safari fire no focusout for a focused pin removed with its stop, which would
    // leave Leaflet's keys taking every key on the page: a key pressed outside turns them off
    // before Leaflet's own listener, on the document, hears it.
    const keyOutside = (event: KeyboardEvent) => {
      if (!(event.target instanceof Node && container.contains(event.target))) map.fire("blur");
    };
    container.addEventListener("focusin", focusIn);
    container.addEventListener("focusout", focusOut);
    document.addEventListener("keydown", keyOutside, { capture: true });
    map.on("zoomend", () => setZoom(map.getZoom()));
    // Leaflet never scrolls its container; the browser may, to show a focused pin, which would
    // shift every pane off its place.
    const unscroll = () => {
      container.scrollTop = 0;
      container.scrollLeft = 0;
    };
    container.addEventListener("scroll", unscroll);
    // Leaflet focuses the map on mousedown and then restores only the window's scroll, but the
    // page scrolls in its own container: focused first without scrolling, Leaflet leaves it.
    // A press on a pin is left alone: moving the focus off a pin shown only for having it would
    // hide the pin before the click lands. A touch fires mousedown only for a tap, never for a
    // swipe, so a swipe scrolling the page past the map leaves it unfocused.
    const focusFirst = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-pin]")) return;
      container.focus({ preventScroll: true });
    };
    container.addEventListener("mousedown", focusFirst, { capture: true });
    // The panel opens and the window resizes without Leaflet knowing its box changed.
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(container);
    mapRef.current = map;
    return () => {
      resize.disconnect();
      container.removeEventListener("mousedown", focusFirst, { capture: true });
      container.removeEventListener("scroll", unscroll);
      container.removeEventListener("focusin", focusIn);
      container.removeEventListener("focusout", focusOut);
      document.removeEventListener("keydown", keyOutside, { capture: true });
      if (framed.current) {
        keptView = { found: framed.current, center: map.getCenter(), zoom: map.getZoom() };
      }
      map.remove();
      mapRef.current = null;
    };
  }, [zoomInTitle, zoomOutTitle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (keptView?.found === found) map.setView(keptView.center, keptView.zoom, { animate: false });
    else if (bounds) map.fitBounds(bounds, { padding: FIT_PADDING, animate: false });
    framed.current = found;
    setZoom(map.getZoom());
  }, [found, bounds]);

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

  // In stop order, so Tab follows the route. Rebuilt only for new stops: the weather, the ticks
  // and the forecast only re-render the pins inside.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!stops) {
      setMarkers(new Map());
      return;
    }
    const added = stops.map((stop) => {
      const pixels = PIN_PIXELS[pinSize(stop.kind)];
      const icon = L.divIcon({ className: "", iconSize: [pixels, pixels] });
      // Not Leaflet's keyboard marker: the pin inside is a real button, and Leaflet would also
      // turn Enter into a click, opening the forecast twice.
      const marker = L.marker([stop.latitude, stop.longitude], {
        icon,
        keyboard: false,
        interactive: false,
      }).addTo(map);
      return { id: stopRowId(stop), marker };
    });
    const shown = new Map<string, { marker: L.Marker; element: HTMLElement }>();
    for (const { id, marker } of added) {
      const element = marker.getElement();
      if (!element) continue;
      // A press on a pin never starts a drag or a double-click zoom of the map.
      L.DomEvent.disableClickPropagation(element);
      shown.set(id, { marker, element });
    }
    setMarkers(shown);
    return () => {
      for (const { marker } of added) marker.remove();
      // The focusout Firefox and Safari skip for a focused pin removed here or just before by
      // React, so the wheel stops zooming the map too; a blur with no focus inside is harmless.
      if (!map.getContainer().contains(document.activeElement)) map.fire("blur");
    };
  }, [stops]);

  // Pins with ticked weather sit over their neighbours. Leaflet reads a marker's order only as
  // it is made or moved, so it is set here; never `setIcon`, which would replace the element
  // the pin is drawn into.
  useEffect(() => {
    const watched = new Set(watchKey.split(" "));
    for (const [id, { marker }] of markers) marker.setZIndexOffset(watched.has(id) ? 1000 : 0);
  }, [watchKey, markers]);

  return {
    containerRef,
    tilesFailed: health === "failed",
    pins: pins.flatMap((pin) => {
      const element = markers.get(pin.id)?.element;
      // Zoomed out too far for it to stand apart from its neighbours.
      const hidden = pin.id !== keptId && (zoom === null ? pin.showFrom > 0 : zoom < pin.showFrom);
      return element ? [{ pin, element, hidden }] : [];
    }),
    /** Keeps a focused pin shown, and brings one reached from the keyboard into view, at once:
     * the browser scrolls a focused element into view right after this, and the pin must be
     * inside the map by then. A mouse press focuses too, but panning then would move the pin
     * from under the pointer. */
    focusPin: (event: FocusEvent<HTMLElement>, pin: ShownPin) => {
      setKeptId(pin.id);
      openedFrom.current = null;
      if (!event.currentTarget.matches(":focus-visible")) return;
      mapRef.current?.panInside([pin.latitude, pin.longitude], {
        padding: FOCUS_PADDING,
        animate: false,
      });
    },
    /** Lets a pin hide again once the focus has moved on, a press on the page's background
     * included; focus going into a dialog (its forecast), or out of the window, comes back to it. */
    blurPin: (event: FocusEvent<HTMLElement>, pin: ShownPin) => {
      const next = event.relatedTarget;
      if (next instanceof Element && next.closest('[role="dialog"]')) return;
      if (next === null && (openedFrom.current === pin.id || !document.hasFocus())) return;
      setKeptId(null);
    },
    /** Opens a pin's forecast, which hands the focus back to it on closing. */
    openPin: (pin: ShownPin, opener: HTMLElement) => {
      openedFrom.current = pin.id;
      openTown(pin.index, opener);
    },
  };
}
