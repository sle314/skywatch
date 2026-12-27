import type { ReactNode, Ref } from "react";
import { HighlightIcon } from "@/weather/highlight-icon.style";
import type { Highlight } from "@/weather/highlights";

const SNOW_PATTERN = "route-graph-snow";

export function GraphFigure({ children }: { children: ReactNode }) {
  return (
    <figure className="flex flex-col gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10 sm:p-4">
      {children}
    </figure>
  );
}

export function GraphCaption({ children }: { children: ReactNode }) {
  return <figcaption className="flex flex-col gap-0.5 px-1">{children}</figcaption>;
}

export function GraphTitle({ children }: { children: string }) {
  return <span className="text-sm font-semibold tracking-tight">{children}</span>;
}

export function GraphSummary({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}

/** Scrolls sideways on narrow screens rather than squashing the labels; a tab stop so the
 * keyboard can scroll it too. */
export function GraphScroll({
  ref,
  label,
  children,
}: {
  ref: Ref<HTMLElement>;
  label: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: Safari can't scroll a region by keyboard unless it takes focus.
    <section ref={ref} aria-label={label} tabIndex={0} className="overflow-x-auto">
      {children}
    </section>
  );
}

/** The drawing and the marks laid over it; never narrower than 40rem (MIN_GRAPH_WIDTH's box),
 * where a phone scrolls. */
export function GraphCanvas({ children }: { children: ReactNode }) {
  return <div className="relative min-w-[40rem]">{children}</div>;
}

/** A run of stops bringing weather ticked to watch for: a tinted band down through the panels,
 * headed by an icon for each kind met, as on the days' strips (`fromRight` lines them up from its
 * right, so a band near the end keeps them inside the drawing). Placed in percent of it. */
export function GraphMark({
  left,
  width,
  top,
  height,
  kinds,
  fromRight,
}: {
  left: number;
  width: number;
  top: number;
  height: number;
  kinds: readonly Highlight[];
  fromRight: boolean;
}) {
  return (
    <div
      data-mark={kinds.join(" ")}
      className={`pointer-events-none absolute flex items-start rounded-sm bg-highlight/15 ${fromRight ? "justify-end" : ""}`}
      style={{ left: `${left}%`, width: `${width}%`, top: `${top}%`, height: `${height}%` }}
    >
      <span className="flex h-4 items-center gap-0.5 px-0.5">
        {kinds.map((kind) => (
          <HighlightIcon key={kind} type={kind} />
        ))}
      </span>
    </div>
  );
}

/** The drawing, scaled to its box; its texts are in the caption and the table, so it is one
 * image to assistive technology. */
export function GraphFrame({
  width,
  height,
  label,
  children,
}: {
  width: number;
  height: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      // Drawing units, as CHAR_WIDTH assumes.
      fontSize={10}
      className="block h-auto w-full select-none"
    >
      {children}
    </svg>
  );
}

/** Diagonal stripes in the rain colour, for snow: readable without telling colours apart. */
export function SnowPattern() {
  return (
    <defs>
      <pattern
        id={SNOW_PATTERN}
        width="4"
        height="4"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="2" height="4" className="fill-chart-1" />
      </pattern>
    </defs>
  );
}

export function NightBand({ x, y, width, height }: Box) {
  return <rect x={x} y={y} width={width} height={height} className="fill-muted" />;
}

export function NightLabel({
  x,
  y,
  transform,
  children,
}: {
  x: number;
  y: number;
  transform: string;
  children: string;
}) {
  return (
    <text
      x={x}
      y={y}
      transform={transform}
      textAnchor="end"
      dominantBaseline="middle"
      className="fill-muted-foreground"
    >
      {children}
    </text>
  );
}

export function GridLine({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return <line x1={x1} x2={x2} y1={y} y2={y} className="stroke-border" strokeWidth="1" />;
}

/** A panel's baseline. */
export function Axis({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return (
    <line x1={x1} x2={x2} y1={y} y2={y} className="stroke-muted-foreground/50" strokeWidth="1" />
  );
}

export function AxisLabel({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="end"
      dominantBaseline="middle"
      className="fill-muted-foreground tabular-nums"
    >
      {children}
    </text>
  );
}

export function PanelTitle({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text x={x} y={y} className="fill-foreground font-medium">
      {children}
    </text>
  );
}

/** Where a new day starts while driving without stops: midnight. */
export function DayBreak({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  return (
    <line x1={x} x2={x} y1={y1} y2={y2} className="stroke-muted-foreground/60" strokeWidth="1" />
  );
}

export function DayLabel({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text x={x} y={y} className="fill-muted-foreground font-medium">
      {children}
    </text>
  );
}

export function TempLine({ path }: { path: string }) {
  return (
    <path
      d={path}
      fill="none"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      className="stroke-chart-2"
    />
  );
}

export function TempDot({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r="3" className="fill-chart-2" />;
}

export function RainBar({ x, y, width, height, snow }: Box & { snow: boolean }) {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      fill={snow ? `url(#${SNOW_PATTERN})` : undefined}
      className={snow ? undefined : "fill-chart-1"}
    />
  );
}

/** The key telling hatched bars are snow. */
export function SnowKey({ x, y }: { x: number; y: number }) {
  return <rect x={x} y={y} width="10" height="10" fill={`url(#${SNOW_PATTERN})`} />;
}

export function SnowKeyLabel({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text x={x} y={y} className="fill-muted-foreground">
      {children}
    </text>
  );
}

export function TownTick({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  return (
    <line x1={x} x2={x} y1={y1} y2={y2} className="stroke-muted-foreground/60" strokeWidth="1" />
  );
}

export function TownLabel({
  x,
  y,
  anchor,
  strong,
  children,
}: {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  /** The town's name, as against its arrival time under it. */
  strong?: boolean;
  children: string;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      className={strong ? "fill-foreground" : "fill-muted-foreground tabular-nums"}
    >
      {children}
    </text>
  );
}

export function AltitudeArea({ path }: { path: string }) {
  return <path d={path} className="fill-emerald-600/15 dark:fill-emerald-400/15" />;
}

export function AltitudeLine({ path }: { path: string }) {
  return (
    <path
      d={path}
      fill="none"
      strokeWidth="1.5"
      strokeLinejoin="round"
      className="stroke-emerald-600 dark:stroke-emerald-400"
    />
  );
}

/** The road's highest point: a dot, its height beside it. */
export function AltitudePeak({
  x,
  y,
  labelX,
  anchor,
  children,
}: {
  x: number;
  y: number;
  labelX: number;
  anchor: "start" | "end";
  children: string;
}) {
  return (
    <>
      <circle cx={x} cy={y} r="2.5" className="fill-emerald-600 dark:fill-emerald-400" />
      <text
        x={labelX}
        y={y}
        textAnchor={anchor}
        dominantBaseline="middle"
        className="fill-foreground font-medium tabular-nums"
      >
        {children}
      </text>
    </>
  );
}

export function GraphDetails({ children }: { children: ReactNode }) {
  return <details className="group px-1 text-xs">{children}</details>;
}

export function GraphDetailsToggle({ children }: { children: string }) {
  return (
    <summary className="w-fit text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
      {children}
    </summary>
  );
}

export function GraphTableScroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: Safari can't scroll a region by keyboard unless it takes focus.
    <section aria-label={label} tabIndex={0} className="relative mt-2 max-h-80 overflow-auto">
      {children}
    </section>
  );
}

export function GraphTable({ children }: { children: ReactNode }) {
  return <table className="w-full border-collapse text-left">{children}</table>;
}

export function GraphHeadCell({ children }: { children: string }) {
  return (
    <th scope="col" className="sticky top-0 bg-card px-2 py-1 font-medium text-muted-foreground">
      {children}
    </th>
  );
}

export function GraphRow({ children }: { children: ReactNode }) {
  return <tr className="border-t">{children}</tr>;
}

export function GraphPlaceCell({ children }: { children: string }) {
  return (
    <th scope="row" className="px-2 py-1 font-medium">
      {children}
    </th>
  );
}

export function GraphCell({ children }: { children: string }) {
  return <td className="px-2 py-1 whitespace-nowrap tabular-nums">{children}</td>;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
