import { Droplets, Thermometer, Wind } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "@/shared/utils";
import type { ConditionKind } from "@/weather/conditions";
import { washOf } from "@/weather/weather-looks";

// A container, so its periods tighten by the card's own width, whatever holds it.
const CARD =
  "@container relative block w-full overflow-hidden rounded-xl bg-card text-left ring-1 ring-foreground/10";

// The button's own focus outline falls outside the card's clipped box, so the card shows it.
const OPENS =
  "transition hover:-translate-y-0.5 hover:shadow-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

const MARKED = "ring-2 ring-primary";

/**
 * The card. When it opens the day's details, a button named `label` covers it, so the whole
 * card takes the click while its content stays readable as text rather than one long button
 * name. A `marked` day is ringed.
 */
export function DayCardFrame({
  onOpen,
  label,
  marked = false,
  ref,
  children,
}: {
  onOpen?: (button: HTMLButtonElement) => void;
  label?: string;
  marked?: boolean;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  return (
    <article className={cn(CARD, onOpen && OPENS, marked && MARKED)}>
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

export function DayCardHeader({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-4 sm:py-3">
      {children}
    </span>
  );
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

export function DaySummary({ children }: { children: ReactNode }) {
  return (
    <span className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">{children}</span>
  );
}

const TAGS = {
  snow: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  rain: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  storm: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
};

export function WeatherTag({ tag, children }: { tag: keyof typeof TAGS; children: string }) {
  return (
    <span
      className={cn(
        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase",
        TAGS[tag],
      )}
    >
      {children}
    </span>
  );
}

/** An hour picked out on the day, such as when a trip gets there. */
export function MarkTag({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap text-primary-foreground">
      {children}
    </span>
  );
}

export function RangeSeparator() {
  return <span className="text-[10px] text-muted-foreground">/</span>;
}

/** Five equal columns, all in view even on a phone's card: a narrow card's cells pad less and,
 * narrower still, its names and conditions are a size smaller, so "Afternoon" and
 * "Thunderstorm" fit a fifth of a 360 px phone. */
export function PeriodRow({ children }: { children: ReactNode }) {
  return <span className="grid grid-cols-5 divide-x">{children}</span>;
}

export function PeriodCell({ kind, children }: { kind?: ConditionKind; children: ReactNode }) {
  return (
    <span className={cn("block min-w-0 px-0.5 py-3 text-center @md:px-2", kind && washOf(kind))}>
      {children}
    </span>
  );
}

export function EmptyPeriod() {
  return <span className="text-xs text-muted-foreground">—</span>;
}

export function PeriodName({ children }: { children: string }) {
  return (
    <span className="mb-1 block truncate text-[9px] font-medium text-muted-foreground uppercase @[22rem]:text-[10px] @md:tracking-wider">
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
    <span className="mb-2 block min-h-[2em] text-[9px] leading-tight break-words hyphens-auto text-muted-foreground @[22rem]:text-[10px]">
      {children}
    </span>
  );
}

export function PeriodFacts({ children }: { children: ReactNode }) {
  return (
    <span className="block space-y-1 font-mono text-[9px] @[22rem]:text-[10px]">{children}</span>
  );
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
