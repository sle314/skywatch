import { Check, ChevronLeft, ChevronRight, LayoutGrid, LoaderCircle, MapPin } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

export function ComparePanel({ children }: { children: ReactNode }) {
  return <section className="relative flex flex-1 flex-col overflow-y-auto">{children}</section>;
}

export function DayStepper({ children }: { children: ReactNode }) {
  return (
    <div className="@container sticky top-0 z-10 flex items-center justify-center gap-1.5 border-b bg-card px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
      {children}
    </div>
  );
}

export function StepButton({
  direction,
  label,
  disabled,
  onClick,
}: {
  direction: "previous" | "next";
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}>
      <Icon aria-hidden="true" />
    </Button>
  );
}

export function StepperDay({ children }: { children: ReactNode }) {
  return (
    <div aria-live="polite" className="w-32 min-w-0 text-center sm:w-auto sm:min-w-44">
      {children}
    </div>
  );
}

/** `short` where a large font leaves no room for "Wednesday"; screen readers hear it in full. */
export function StepperWeekday({ short, children }: { short: string; children: string }) {
  return (
    <h2 className="text-xs font-semibold tracking-tight sm:text-sm">
      <span className="@max-[10.5rem]:sr-only">{children}</span>
      <span aria-hidden="true" className="hidden @max-[10.5rem]:inline">
        {short}
      </span>
    </h2>
  );
}

export function StepperDate({ children }: { children: string }) {
  return <p className="font-mono text-2xs text-muted-foreground sm:text-xs">{children}</p>;
}

export function CompareActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-6">
      {children}
    </div>
  );
}

/** An on / off button: its label stays the same, `aria-pressed` says which it is, and a check
 * shows it on even where forced colours flatten the fill. Pressed in forced colours, only its
 * contents opt out, as the backplate drawn behind text would hide it on the Highlight fill; the
 * button itself keeps the system's focus outline. */
export function CompactToggle({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      size="sm"
      variant={pressed ? "secondary" : "outline"}
      aria-pressed={pressed}
      onClick={onClick}
      className="forced-colors:aria-pressed:bg-[Highlight] forced-colors:aria-pressed:text-[HighlightText] forced-colors:aria-pressed:*:forced-color-adjust-none"
    >
      {pressed ? <Check aria-hidden="true" /> : <LayoutGrid aria-hidden="true" />}
      <span>{children}</span>
    </Button>
  );
}

// `content-start` keeps the grid's rows their own height in a list stretched to fill the panel.
const ROWS = {
  full: "flex-1 space-y-4 p-3 sm:space-y-6 sm:p-6",
  compact:
    "grid flex-1 grid-cols-[repeat(auto-fill,minmax(min(10rem,100%),1fr))] content-start gap-3 p-3 sm:gap-4 sm:p-6",
};

export function CityRows({ compact, children }: { compact: boolean; children: ReactNode }) {
  return <ul className={compact ? ROWS.compact : ROWS.full}>{children}</ul>;
}

export function CompareNote({ children }: { children: string }) {
  return <p className="px-3 pt-3 text-sm text-muted-foreground sm:px-6">{children}</p>;
}

export function NoCities({ children }: { children: string }) {
  return (
    <p className="flex h-32 items-center justify-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function CityRowHeading({ compact, children }: { compact: boolean; children: ReactNode }) {
  return compact ? (
    <h3 className="mb-2 flex flex-wrap items-center gap-x-2 px-1">{children}</h3>
  ) : (
    <h3 className="mb-2 flex items-center gap-2 px-1">
      <MapPin aria-hidden="true" className="size-4 text-muted-foreground" />
      {children}
    </h3>
  );
}

/** The name and country: side by side, or in a compact card one under the other, so a long
 * name never squeezes the country out. */
export function CityRowTitle({ compact, children }: { compact: boolean; children: ReactNode }) {
  return (
    <span
      className={
        compact
          ? "flex max-w-full min-w-0 basis-full flex-col items-start whitespace-nowrap"
          : "flex items-center gap-2"
      }
    >
      {children}
    </span>
  );
}

/** The place's name, which opens its forecast in a dialog. */
export function CityNameButton({
  label,
  title,
  compact,
  onOpen,
  children,
}: {
  label: string;
  /** The name and country in full, for when a compact card cuts them short. */
  title: string;
  compact: boolean;
  onOpen: (button: HTMLButtonElement) => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(event.currentTarget)}
      className={cn(
        "rounded-sm text-sm font-semibold tracking-tight underline-offset-4 hover:underline focus-visible:underline",
        compact && "max-w-full truncate",
      )}
    >
      {children}
    </button>
  );
}

export function CityRowCountry({ compact, children }: { compact: boolean; children: string }) {
  return (
    <span
      className={cn(
        "text-xs font-normal text-muted-foreground",
        compact && "min-h-4 max-w-full truncate",
      )}
    >
      {children}
    </span>
  );
}

/** The place's day of the trip: at the heading's end, or on its own line in a compact card. */
export function CityRowDay({ compact, children }: { compact: boolean; children: string }) {
  return (
    <span
      className={cn(
        "font-mono text-xs text-muted-foreground",
        compact ? "basis-full truncate" : "ml-auto",
      )}
    >
      {children}
    </span>
  );
}

/** A native select, which phones show as their own picker, named by its wrapping label. */
export function VisitDaySelect({
  label,
  compact,
  value,
  onChange,
  children,
}: {
  label: string;
  /** Stacks the label above a full-width select, as "Day 12 · Wed, Dec 30" doesn't fit beside it
   * in a compact card. */
  compact: boolean;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn("mb-2 flex gap-2 px-1 text-xs", compact ? "flex-col gap-1" : "items-center")}
    >
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={onChange}
        className="h-8 min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        {children}
      </select>
    </label>
  );
}

/** A note where the day's card goes; a compact one as tall as a compact card, so the card
 * arriving in its place doesn't jump. Forced colours drop the ring, so a border outlines it. */
export function RowNote({ compact, children }: { compact: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl bg-card ring-1 ring-foreground/10 forced-colors:border",
        compact ? "h-49 px-3 text-center" : "h-32",
      )}
    >
      {children}
    </div>
  );
}

export function RowSpinner({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label}>
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-muted-foreground" />
    </span>
  );
}

export function RowText({ failed = false, children }: { failed?: boolean; children: string }) {
  return (
    <p className={failed ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
      {children}
    </p>
  );
}
