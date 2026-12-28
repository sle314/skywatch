import { Droplets, Thermometer, Wind } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "@/shared/utils";
import type { ConditionKind } from "@/weather/conditions";
import { washOf } from "@/weather/weather-looks";

// A container, so its periods tighten by the card's own width, whatever holds it.
// Forced colours drop the ring, a box shadow, so a border outlines the card there.
const CARD =
  "@container relative block w-full overflow-hidden rounded-xl bg-card text-left ring-1 ring-foreground/10 forced-colors:border";

// The button's own focus outline falls outside the card's clipped box, so the card shows it.
const OPENS =
  "transition hover:-translate-y-0.5 hover:shadow-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

const MARKED = "ring-2 ring-primary";

const TODAY = "ring-primary/40";

/**
 * The card. When it opens the day's details, a button named `label` covers it, so the whole
 * card takes the click while its content stays readable as text rather than one long button
 * name. A `marked` day is ringed, today more faintly; marked wins when it is both.
 */
export function DayCardFrame({
  onOpen,
  label,
  marked = false,
  today = false,
  compact = false,
  ref,
  children,
}: {
  onOpen?: (button: HTMLButtonElement) => void;
  label?: string;
  marked?: boolean;
  today?: boolean;
  /** As tall as a compact note, so a card that arrives in its place doesn't jump. */
  compact?: boolean;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  return (
    <article
      className={cn(CARD, compact && "min-h-49", onOpen && OPENS, today && TODAY, marked && MARKED)}
    >
      {children}
      {onOpen && (
        <button
          ref={ref}
          type="button"
          onClick={(event) => onOpen(event.currentTarget)}
          className="absolute inset-0"
        >
          <span className="sr-only">{label}</span>
        </button>
      )}
    </article>
  );
}

/** A compact header keeps room for a second line of tags, so every card's lines sit level. */
export function DayCardHeader({
  compact = false,
  children,
}: {
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={
        compact
          ? "flex min-h-14 flex-wrap content-start items-center gap-x-1.5 gap-y-1 border-b px-2 py-1.5"
          : "flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-2.5 sm:px-4 sm:py-3"
      }
    >
      {children}
    </span>
  );
}

/** Min / max kept together, so the tags before them are what wraps on a narrow card. */
export function DayRange({ children }: { children: ReactNode }) {
  return <span className="flex items-center gap-1.5 whitespace-nowrap">{children}</span>;
}

export function DayHeading({ children }: { children: ReactNode }) {
  return <span className="flex shrink-0 items-baseline gap-2 whitespace-nowrap">{children}</span>;
}

export function DayName({ children }: { children: string }) {
  return <span className="text-sm font-semibold tracking-tight">{children}</span>;
}

export function DayDate({ children }: { children: string }) {
  return <span className="font-mono text-xs text-muted-foreground">{children}</span>;
}

/** Moves under the date once its widest tag won't fit beside it, the low and high still last. */
export function DaySummary({ children }: { children: ReactNode }) {
  return (
    <span className="flex min-w-min grow basis-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
      {children}
    </span>
  );
}

const TAG =
  "rounded-full px-1.5 py-0.5 text-2xs font-semibold tracking-wider whitespace-nowrap uppercase";

const TAGS = {
  snow: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  rain: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  storm: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  ice: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  hail: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  wind: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
};

export function WeatherTag({ tag, children }: { tag: keyof typeof TAGS; children: string }) {
  return <span className={cn(TAG, TAGS[tag])}>{children}</span>;
}

export function TodayTag({ children }: { children: string }) {
  return <span className={cn(TAG, "bg-primary/10 text-primary")}>{children}</span>;
}

export function RangeSeparator() {
  return <span className="text-2xs text-muted-foreground">/</span>;
}

/** Five equal columns, all in view even on a phone's card: a narrow card's cells pad less and,
 * narrower still, its names and conditions are a size smaller, so "Afternoon" and
 * "Thunderstorm" fit a fifth of a 360 px phone. Where a large font makes a fifth narrower than
 * a column's 3rem of time and temperature, fewer columns fit a row and the rest wrap below; on a
 * card narrower than any phone's at a normal font, each column is wide enough for those words. */
export function PeriodRow({ children }: { children: ReactNode }) {
  return (
    <span className="grid grid-cols-[repeat(auto-fit,minmax(max(calc(20%_-_1px),3rem),1fr))] overflow-hidden @max-[17rem]:grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))]">
      {children}
    </span>
  );
}

// Each cell draws its left and top line over its neighbour's and the row clips those on its
// edges, so the lines read as one grid however many columns fit, never doubling the header's.
export function PeriodCell({ kind, children }: { kind?: ConditionKind; children: ReactNode }) {
  return (
    <span
      className={cn(
        "-mt-px -ml-px block min-w-0 border-t border-l px-0.5 py-3 text-center @md:px-2",
        kind && washOf(kind),
      )}
    >
      {children}
    </span>
  );
}

export function CompactPeriods({ children }: { children: ReactNode }) {
  return <span className="block">{children}</span>;
}

/** One period on one line, a line's height even for a missing period's dash so every card's
 * five lines sit level; a card too narrow for it, as at a large font, wraps the chance under. */
export function CompactPeriod({ kind, children }: { kind?: ConditionKind; children: ReactNode }) {
  return (
    <span
      className={cn(
        "flex min-h-7 flex-wrap items-center gap-x-1 px-2 whitespace-nowrap",
        kind && washOf(kind),
      )}
    >
      {children}
    </span>
  );
}

export function CompactTime({ children }: { children: string }) {
  return <span className="font-mono text-xs text-muted-foreground">{children}</span>;
}

/** The condition in words for screen readers; the icon says it on sight. */
export function CompactCondition({ children }: { children: string }) {
  return <span className="sr-only">{children}</span>;
}

/** The chance of rain at the line's end, named for screen readers as the full card's is. */
export function CompactChance({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="ml-auto flex items-center gap-0.5 font-mono text-2xs text-muted-foreground">
      <Droplets aria-hidden="true" className="size-3 shrink-0" />
      <span className="sr-only">{label}</span>
      {children}
    </span>
  );
}

export function EmptyPeriod() {
  return <span className="text-xs text-muted-foreground">—</span>;
}

export function PeriodName({ children }: { children: string }) {
  return (
    <span className="mb-1 block truncate text-3xs font-medium text-muted-foreground uppercase @[22rem]:text-2xs @md:tracking-wider">
      {children}
    </span>
  );
}

export function PeriodTime({ children }: { children: string }) {
  return <span className="mb-2 block font-mono text-xs text-muted-foreground">{children}</span>;
}

export function PeriodTemperature({ children }: { children: ReactNode }) {
  return <span className="my-1 block">{children}</span>;
}

export function PeriodCondition({ children }: { children: string }) {
  return (
    <span className="mb-2 block min-h-[2em] text-3xs leading-tight break-words hyphens-auto text-muted-foreground @[22rem]:text-2xs">
      {children}
    </span>
  );
}

export function PeriodFacts({ children }: { children: ReactNode }) {
  return <span className="block space-y-1 font-mono text-3xs @[22rem]:text-2xs">{children}</span>;
}

const FACT_ICONS = { chance: Droplets, wind: Wind, humidity: Thermometer };

// Wind's unit names it, so a narrow card drops its icon to fit "105 km/h" in a fifth of a
// 320 px phone; chance and humidity, both percentages, keep theirs to tell them apart.
const ICON_SHOWN = { chance: "block", wind: "hidden @[22rem]:block", humidity: "block" };

/** A fact named in text for screen readers, since a card's covering button keeps a hover
 * tooltip from showing: the icon tells the facts apart on sight. Narrower still than a fact
 * fits, it wraps under its icon rather than overlap the next cell. */
export function PeriodFact({
  fact,
  label,
  children,
}: {
  fact: keyof typeof FACT_ICONS;
  label: string;
  children: ReactNode;
}) {
  const Icon = FACT_ICONS[fact];
  return (
    <span className="flex flex-wrap items-center justify-center gap-x-1 text-muted-foreground">
      <Icon aria-hidden="true" className={cn("size-3 shrink-0", ICON_SHOWN[fact])} />
      <span className="sr-only">{label}</span>
      {children}
    </span>
  );
}
