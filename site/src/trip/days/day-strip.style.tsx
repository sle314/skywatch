import type { ReactNode } from "react";

export function StripBlock({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1 px-3 py-2 @md:px-4">{children}</div>;
}

/** The drawing's box; the line and the bars stretch to it. Its figures are in the caption beside
 * it, so assistive technology skips it. */
export function StripDrawing({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="relative h-10">
      {children}
    </div>
  );
}

/** Stretches to the drawing's box, so its stroke is kept from scaling. */
export function StripLine({
  width,
  height,
  path,
}: {
  width: number;
  height: number;
  path: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 size-full overflow-visible"
    >
      <path
        d={path}
        fill="none"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-chart-2"
      />
    </svg>
  );
}

const BAR_FILL = {
  rain: "bg-chart-1",
  // Diagonal stripes, as in the whole route's chart; a CSS fill, so they never stretch with
  // the card as an svg pattern under `preserveAspectRatio="none"` would.
  snow: "bg-[repeating-linear-gradient(45deg,var(--chart-1)_0_1.5px,transparent_1.5px_3px)]",
  rainHighlighted: "bg-highlight",
  snowHighlighted:
    "bg-[repeating-linear-gradient(45deg,var(--color-highlight)_0_1.5px,transparent_1.5px_3px)]",
} as const;

/** A stop's rain, placed in percent of the drawing; `highlighted` in the warning colour. */
export function StripBar({
  left,
  width,
  top,
  height,
  snow,
  highlighted,
}: {
  left: number;
  width: number;
  top: number;
  height: number;
  snow: boolean;
  highlighted: boolean;
}) {
  const fill = `${snow ? "snow" : "rain"}${highlighted ? "Highlighted" : ""}` as const;
  return (
    <div
      // Not the rows' `data-highlighted`: the strip sits in the same day card as its rows.
      data-highlighted-bar={highlighted || undefined}
      className={`absolute ${BAR_FILL[fill]}`}
      style={{ left: `${left}%`, width: `${width}%`, top: `${top}%`, height: `${height}%` }}
    />
  );
}

/** A stop bringing weather ticked to watch for: a faint column the drawing's height, topped by
 * a solid tick above the line, the shape that tells it without the colour. */
export function StripMark({ left, width }: { left: number; width: number }) {
  return (
    <div
      data-mark
      className="absolute inset-y-0 border-t-[3px] border-highlight bg-highlight/15"
      style={{ left: `${left}%`, width: `${width}%` }}
    />
  );
}

/** The drawing's place on a day with nothing to draw, its height so the day's rows line up with
 * its neighbours'. */
export function StripBlank() {
  return <div aria-hidden="true" className="h-10 rounded-md border border-dashed" />;
}

/** Always two lines high, so every day's strip is of one height and the rows below start level;
 * cut only past two (the full text stays in the page for assistive technology, and in a
 * tooltip). */
export function StripCaption({ children }: { children: string }) {
  return (
    <p title={children} className="line-clamp-2 min-h-8 text-xs text-muted-foreground">
      {children}
    </p>
  );
}

/** Holds the strip's place while the forecast loads: the drawing's and the caption's two lines'
 * heights, so nothing moves when it lands. */
export function StripPlaceholder() {
  return (
    <div className="flex animate-pulse flex-col gap-1 px-3 py-2 @md:px-4">
      <div className="h-10 rounded-md bg-muted" />
      <div className="flex h-8 flex-col justify-center gap-1.5">
        <div className="h-3 w-1/2 rounded-sm bg-muted" />
        <div className="h-3 w-1/3 rounded-sm bg-muted" />
      </div>
    </div>
  );
}
