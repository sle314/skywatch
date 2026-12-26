import "leaflet/dist/leaflet.css";
import { useTranslations } from "next-intl";
import type { FocusEvent, MouseEvent } from "react";
import { createPortal } from "react-dom";
import type { RouteMapView, ShownPin } from "@/trip/map/route-map.helpers";
import {
  MapCanvas,
  NightBadge,
  PinButton,
  PinChip,
  PinDot,
  PinWeather,
  TilesNote,
  WatchBadge,
} from "@/trip/map/route-map-canvas.style";
import type { MapLoad } from "@/trip/map/use-route-map";
import { useRouteMapCanvas } from "@/trip/map/use-route-map-canvas";

export interface RouteMapCanvasProps {
  map: RouteMapView;
  /** Told once the map is drawn, or that its code failed to load. */
  onLoad: (outcome: Exclude<MapLoad, "loading">) => void;
}

/** The Leaflet map itself, loaded only in the browser and only once the map is opened; each
 * stop's pin is drawn by React into its marker's element. */
export function RouteMapCanvas({ map, onLoad }: RouteMapCanvasProps) {
  const t = useTranslations();
  const canvas = useRouteMapCanvas(map, onLoad, t);
  return (
    <>
      <MapCanvas ref={canvas.containerRef} label={t("trip.mapKeys")} />
      {canvas.pins.map(({ pin, element, hidden }) =>
        createPortal(
          <StopPin
            pin={pin}
            hidden={hidden}
            onClick={(event) => canvas.openPin(pin, event.currentTarget)}
            onFocus={(event) => canvas.focusPin(event, pin)}
            onBlur={(event) => canvas.blurPin(event, pin)}
          />,
          element,
          pin.id,
        ),
      )}
      <TilesNote>{canvas.tilesFailed ? t("trip.mapTilesFailed") : null}</TilesNote>
    </>
  );
}

function StopPin({
  pin,
  hidden,
  onClick,
  onFocus,
  onBlur,
}: {
  pin: ShownPin;
  hidden: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onFocus: (event: FocusEvent<HTMLButtonElement>) => void;
  onBlur: (event: FocusEvent<HTMLButtonElement>) => void;
}) {
  return (
    <PinButton
      label={pin.label}
      face={pin.face}
      size={pin.size}
      hidden={hidden}
      night={pin.night}
      watch={pin.watched}
      onClick={onClick}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      {pin.condition && <PinWeather kind={pin.condition} />}
      {pin.dot && <PinDot />}
      {pin.night && <NightBadge />}
      {pin.watched && <WatchBadge />}
      <PinChip name={pin.hover.name} time={pin.hover.time} />
    </PinButton>
  );
}
