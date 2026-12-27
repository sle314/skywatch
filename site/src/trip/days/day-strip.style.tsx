import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";
import { HighlightIcon } from "@/weather/highlight-icon.style";
import type { Highlight } from "@/weather/highlights";

export function StripBlock({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1 px-3 py-2 @md:px-4">{children}</div>;
}

/** The drawing and the bands behind it; with something ticked to watch for, a row above it for
 * the bands' icons, on every day alike so the days' rows still start level. */
export function StripFrame({ watching, children }: { watching: boolean; children: ReactNode }) {
  return <div className={watching ? "relative pt-4" : "relative"}>{children}</div>;
}

/** The drawing's box; the line and the bars stretch to it. Its figures are in the summary line
 * above it, so assistive technology skips it. */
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
} as const;

/** A stop's rain, placed in percent of the drawing, in its own colour whatever is ticked. */
export function StripBar({
  left,
  width,
  top,
  height,
  snow,
}: {
  left: number;
  width: number;
  top: number;
  height: number;
  snow: boolean;
}) {
  return (
    <div
      className={`absolute ${BAR_FILL[snow ? "snow" : "rain"]}`}
      style={{ left: `${left}%`, width: `${width}%`, top: `${top}%`, height: `${height}%` }}
    />
  );
}

/** A run of stops bringing weather ticked to watch for: a tinted band the frame's height, headed
 * by an icon for each kind met, which tell the kinds apart where the tint can't. Icons that
 * don't fit the band run past it, toward the strip's middle (`fromRight` lines them up from the
 * band's right). */
export function StripMark({
  left,
  width,
  kinds,
  fromRight,
}: {
  left: number;
  width: number;
  kinds: Highlight[];
  fromRight: boolean;
}) {
  return (
    <div
      data-mark={kinds.join(" ")}
      className={`absolute inset-y-0 flex items-start rounded-sm bg-highlight/15 ${fromRight ? "justify-end" : ""}`}
      style={{ left: `${left}%`, width: `${width}%` }}
    >
      <span className="flex h-4 items-center gap-0.5 px-0.5">
        {kinds.map((kind) => (
          <HighlightIcon key={kind} type={kind} />
        ))}
      </span>
    </div>
  );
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

/** Holds the caption's place while the forecast loads, so nothing moves when it lands. */
export function StripPlaceholder() {
  return (
    <div className="animate-pulse px-3 py-2 @md:px-4">
      <div className="flex h-8 flex-col justify-center gap-1.5">
        <div className="h-3 w-1/2 rounded-sm bg-muted" />
        <div className="h-3 w-1/3 rounded-sm bg-muted" />
      </div>
    </div>
  );
}

/** The day's summary, opening the strip's drawing under it; the drawing is folded away at
 * first, so the day's stops come first. */
export function StripToggle({
  open,
  controls,
  onClick,
  children,
}: {
  open: boolean;
  controls: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      title={children}
      onClick={onClick}
      className="-mx-1 flex min-h-8 items-center gap-1.5 rounded-sm px-1 text-left text-xs text-muted-foreground hover:text-foreground"
    >
      <ChevronRight
        aria-hidden="true"
        className={`size-3.5 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
      />
      <span className="line-clamp-2">{children}</span>
    </button>
  );
}

/** Gutters either side for the scale's figures, on every day alike so the days' drawings line up. */
export function StripPanel({
  id,
  open,
  children,
}: {
  id: string;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <div id={id} hidden={!open} className="pr-9 pl-7">
      {children}
    </div>
  );
}

const TICK_SIDE = { left: "right-full pr-1.5", right: "left-full pl-1.5" } as const;

/** A figure of the scale, level with the height it names, in the gutter beside the drawing. */
export function StripTick({
  side,
  top,
  children,
}: {
  side: keyof typeof TICK_SIDE;
  top: number;
  children: string;
}) {
  return (
    <span
      style={{ top: `${top}%` }}
      className={cn(
        "absolute -translate-y-1/2 text-3xs whitespace-nowrap text-muted-foreground tabular-nums",
        TICK_SIDE[side],
      )}
    >
      {children}
    </span>
  );
}

/** The day's first and last hour, under the drawing's two ends. */
export function StripTimes({ from, to }: { from: string; to: string }) {
  return (
    <div
      aria-hidden="true"
      className="mt-0.5 flex justify-between text-3xs text-muted-foreground tabular-nums"
    >
      <span>{from}</span>
      <span>{to}</span>
    </div>
  );
}
