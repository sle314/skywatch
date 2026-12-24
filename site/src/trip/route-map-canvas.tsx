import "leaflet/dist/leaflet.css";
import { useTranslations } from "next-intl";
import type { RouteMapView } from "@/trip/route-map.helpers";
import { MapCanvas, TilesNote } from "@/trip/route-map-canvas.style";
import type { MapLoad } from "@/trip/use-route-map";
import { useRouteMapCanvas } from "@/trip/use-route-map-canvas";

export interface RouteMapCanvasProps {
  map: RouteMapView;
  /** Told once the map is drawn, or that its code failed to load. */
  onLoad: (outcome: Exclude<MapLoad, "loading">) => void;
}

/** The Leaflet map itself, loaded only in the browser and only once the map is opened. */
export function RouteMapCanvas({ map, onLoad }: RouteMapCanvasProps) {
  const t = useTranslations();
  const canvas = useRouteMapCanvas(map, onLoad, t);
  return (
    <>
      <MapCanvas ref={canvas.containerRef} label={t("trip.mapKeys")} />
      <TilesNote>{canvas.tilesFailed ? t("trip.mapTilesFailed") : null}</TilesNote>
    </>
  );
}
