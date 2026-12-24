import { Moon, TriangleAlert } from "lucide-react";
import type { FocusEvent, MouseEvent, ReactNode, Ref } from "react";
import { cn } from "@/shared/utils";
import type { PinFace, PinSize } from "@/trip/route-map.helpers";
import type { ConditionKind } from "@/weather/conditions";
import { ConditionIcon } from "@/weather/weather-marks";

/** Leaflet's container. `isolate` keeps its panes and controls (z-index up to 1000) under the
 * page's dialogs; in dark, only the tiles are inverted, so the line and pins keep their colours.
 * Its class never changes: React would rewrite it, wiping the classes Leaflet adds; `thin` (towns
 * hidden, zoomed out) is an attribute instead. A hovered or focused pin rises over its
 * neighbours, whose order Leaflet sets inline. */
export function MapCanvas({
  ref,
  label,
  thin,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  label: string;
  thin: boolean;
  children?: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls and its default layout breaks Leaflet's panes
    <div
      ref={ref}
      role="group"
      aria-label={label}
      data-thin={thin || undefined}
      className="isolate data-thin:[&_[data-thinnable]]:hidden [&_.leaflet-marker-icon:has(:hover,:focus-visible)]:z-[10000]! h-72 w-full rounded-xl bg-muted! ring-1 ring-foreground/10 sm:h-96 lg:h-[28rem] dark:[&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.9)_contrast(0.9)]"
    >
      {children}
    </div>
  );
}

/** Mounted empty with the map, so the note is announced when it fills; empty, it takes no room
 * but stays in the accessibility tree, which a live region must be in before it changes. */
export function TilesNote({ children }: { children: string | null }) {
  return (
    <p role="status" className="text-sm text-muted-foreground empty:sr-only">
      {children}
    </p>
  );
}

const PIN_FACES: Record<PinFace, string> = {
  weather: "bg-card ring-1 ring-foreground/20",
  beyond: "border-2 border-dashed border-muted-foreground bg-card/70",
  plain: "bg-card ring-1 ring-foreground/20",
};

/** A stop on the map: a disc showing its weather on arrival, opening its forecast. */
export function PinButton({
  label,
  face,
  size,
  thinnable,
  night,
  watch,
  onClick,
  onFocus,
  children,
}: {
  label: string;
  face: PinFace;
  size: PinSize;
  thinnable: boolean;
  night: boolean;
  /** Ticked weather met here: a ring in the highlight colour, beside the badge's shape. */
  watch: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onFocus: (event: FocusEvent<HTMLButtonElement>) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-pin=""
      data-thinnable={thinnable || undefined}
      data-night={night || undefined}
      data-watch={watch || undefined}
      onClick={onClick}
      onFocus={onFocus}
      className={cn(
        "group pointer-events-auto relative flex size-full cursor-pointer items-center justify-center rounded-full shadow",
        PIN_FACES[face],
        size === "end" && "ring-2 ring-primary",
        watch && "ring-2 ring-highlight",
      )}
    >
      {children}
    </button>
  );
}

export function PinWeather({ kind }: { kind: ConditionKind }) {
  return <ConditionIcon kind={kind} />;
}

/** No weather to show: a small dot marks the spot. */
export function PinDot() {
  return <span aria-hidden="true" className="size-2 rounded-full bg-primary" />;
}

export function NightBadge() {
  return (
    <span
      aria-hidden="true"
      className="absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-card ring-1 ring-foreground/20"
    >
      <Moon className="size-2.5 text-foreground" />
    </span>
  );
}

/** The stop's name and time over the pin on hover or keyboard focus; the button's name already
 * says it to assistive technology. */
export function PinChip({ name, time }: { name: string; time: string | null }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full left-1/2 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-popover px-1.5 py-0.5 text-xs text-popover-foreground shadow ring-1 ring-foreground/10 group-hover:block group-focus-visible:block"
    >
      {name}
      {time && <span className="ml-1 text-muted-foreground">{time}</span>}
    </span>
  );
}

export function WatchBadge() {
  return (
    <span
      aria-hidden="true"
      className="absolute -top-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-card ring-1 ring-highlight"
    >
      <TriangleAlert className="size-2.5 text-highlight" />
    </span>
  );
}
