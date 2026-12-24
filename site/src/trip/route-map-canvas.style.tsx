import type { ReactNode, Ref } from "react";

/** Leaflet's container. `isolate` keeps its panes and controls (z-index up to 1000) under the
 * page's dialogs; in dark, only the tiles are inverted, so the line keeps its colours. Its class
 * never changes: React would rewrite it, wiping the classes Leaflet adds. */
export function MapCanvas({
  ref,
  label,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  label: string;
  children?: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls and its default layout breaks Leaflet's panes
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className="isolate h-72 w-full rounded-xl bg-muted! ring-1 ring-foreground/10 sm:h-96 lg:h-[28rem] dark:[&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.9)_contrast(0.9)]"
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
