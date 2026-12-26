import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { errorMessage } from "@/shared/error-message";
import type { RouteMapView } from "@/trip/map/route-map.helpers";
import {
  LegendItem,
  LegendList,
  MapAside,
  MapEnd,
  MapNote,
  MapPlaceholder,
  MapRegion,
  SkipLink,
} from "@/trip/map/route-map.style";
import type { RouteMapCanvasProps } from "@/trip/map/route-map-canvas";
import { useMapUnavailable, useRouteMap } from "@/trip/map/use-route-map";

const ASIDE_ID = "route-map-aside";
const END_ID = "route-map-end";
const END_HREF = `#${END_ID}`;

/** In this module, not its own, as a chunk that failed to load can't load another. */
function MapUnavailable({ onLoad }: RouteMapCanvasProps) {
  useMapUnavailable(onLoad);
  return null;
}

// Leaflet reads `window` as it is imported, so its module must stay out of the server's.
const RouteMapCanvas = dynamic<RouteMapCanvasProps>(
  () =>
    import("@/trip/map/route-map-canvas")
      .then((module) => module.RouteMapCanvas)
      .catch((error: unknown) => {
        console.warn("route_map_load_failed", {
          message: errorMessage(error),
        });
        return MapUnavailable;
      }),
  { ssr: false },
);

/** The route on a map, beside the stop list, which stays the full account of the same places;
 * its legend names only the marks it shows. */
export function RouteMap({
  ref,
  id,
  map,
}: {
  ref: Ref<HTMLElement>;
  id: string;
  map: RouteMapView;
}) {
  const t = useTranslations();
  const { endRef, skipMap, load, setLoad } = useRouteMap();
  return (
    <MapRegion ref={ref} id={id} label={t("trip.mapRegion")} describedBy={ASIDE_ID}>
      <SkipLink href={END_HREF} onClick={skipMap}>
        {t("trip.mapSkip")}
      </SkipLink>
      <MapAside id={ASIDE_ID}>{t("trip.mapAside")}</MapAside>
      <MapPlaceholder busy={load === "loading"} hidden={load === "shown"}>
        {load === "failed" ? t("trip.mapFailed") : t("trip.mapLoading")}
      </MapPlaceholder>
      <RouteMapCanvas map={map} onLoad={setLoad} />
      <MapEnd ref={endRef} id={END_ID}>
        {map.forecastFailed && <MapNote>{t("trip.mapForecastFailed")}</MapNote>}
        <LegendList>
          {map.legend.map((line) => (
            <LegendItem key={line.mark} mark={line.mark}>
              {line.text}
            </LegendItem>
          ))}
        </LegendList>
      </MapEnd>
    </MapRegion>
  );
}
