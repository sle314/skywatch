import { Globe, LoaderCircle, Moon, TriangleAlert } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

export function StopsSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-3">
      {children}
    </section>
  );
}

export function StopsHeading({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">{children}</div>
  );
}

export function StopsTitle({ children }: { children: string }) {
  return <h2 className="text-sm font-semibold tracking-tight">{children}</h2>;
}

export function StopsSummary({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function ListSpinner({ label }: { label: string }) {
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 rounded-xl bg-card p-4 text-sm text-muted-foreground ring-1 ring-foreground/10"
    >
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      {label}
    </p>
  );
}

export function ListError({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-center gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      <p className="text-sm text-destructive">{message}</p>
      {children}
    </div>
  );
}

/** The days of driving, up to four side by side as the results get wide enough (by their own
 * width), stacked on phones. */
export function StopsDays({ single, children }: { single: boolean; children: ReactNode }) {
  return (
    <div className="@container">
      <div
        className={cn(
          "grid items-start gap-3",
          !single && "@xl:grid-cols-2 @xl:gap-4 @4xl:grid-cols-3 @6xl:grid-cols-4",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** A day of driving as a card of its own; `label` names it, null for a trip of one day. */
export function DaySection({ label, children }: { label: string | null; children: ReactNode }) {
  return (
    <section
      aria-label={label ?? undefined}
      className="@container flex min-w-0 flex-col divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
    >
      {children}
    </section>
  );
}

/** A day's heading, route and figures; `slim` for a trip of one day, its figures alone. */
export function DayHeader({ slim, children }: { slim: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 px-3 @md:px-4",
        slim ? "py-2" : "bg-secondary/30 py-2.5",
      )}
    >
      {children}
    </div>
  );
}

export function DayFacts({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1">{children}</div>;
}

export function DayTitle({ children }: { children: string }) {
  return (
    <h3 className="text-xs font-semibold tracking-wider text-primary uppercase">{children}</h3>
  );
}

export function DayRoute({ children }: { children: string }) {
  return <p className="truncate text-sm font-medium">{children}</p>;
}

export function DayFact({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground tabular-nums">{children}</span>;
}

export function DayWarning({ children }: { children: string }) {
  return <span className="text-xs font-medium text-destructive">{children}</span>;
}

/** How many of the day's stops bring weather ticked to watch for. */
export function DayHighlight({ children }: { children: string }) {
  return (
    <span className="flex items-center gap-1 text-xs font-medium text-highlight">
      <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

export function DayFooter({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-2 pr-2">{children}</div>;
}

/** Where to look for a bed near the day's night, on its own line under it. */
export function SleepStay({ children }: { children: ReactNode }) {
  return (
    <div className="flex basis-full flex-wrap items-baseline gap-x-3 gap-y-1 px-3 pb-2 text-xs @md:px-4">
      {children}
    </div>
  );
}

/** The words leading into the links, so they read as places to stay at a glance. */
export function SleepLead({ children }: { children: string }) {
  return <span className="text-muted-foreground">{children}</span>;
}

/** Links to places to stay near the day's night. */
export function SleepLinks({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-x-3 gap-y-1">
      {children}
    </ul>
  );
}

/** A site's search for places to stay, opening in a new tab. */
export function SleepLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: string;
}) {
  return (
    <li>
      <a
        href={href}
        aria-label={label}
        target="_blank"
        rel="noopener noreferrer"
        className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        {children}
      </a>
    </li>
  );
}

/** Where the day ends, under its last stop. */
export function DayNight({ children }: { children: string }) {
  return <p className="px-3 py-2 text-xs font-medium text-primary @md:px-4">{children}</p>;
}

export function Stops({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ol aria-label={label} className="divide-y empty:hidden">
      {children}
    </ol>
  );
}

/** A row of the stop list; without a departure there is no time column, and on a card narrower
 * than any phone's at a normal font the time sits over the rest. A `highlighted` row, bringing
 * weather ticked to watch for, gets a bar down its left edge, a shape beside the colour. */
export function StopItem({
  chosen,
  timed,
  highlighted,
  children,
}: {
  chosen: boolean;
  timed: boolean;
  highlighted: boolean;
  children: ReactNode;
}) {
  return (
    <li
      // Absent rather than "false" when not highlighted, so `[data-highlighted]` finds only these.
      data-highlighted={highlighted || undefined}
      className={cn(
        "grid items-center gap-x-3 gap-y-1.5 px-3 py-2.5 @md:px-4",
        timed
          ? "grid-cols-[3.5rem_minmax(0,1fr)] @max-[16rem]:grid-cols-[minmax(0,1fr)] @xl:grid-cols-[4rem_minmax(0,14rem)_minmax(0,1fr)]"
          : "grid-cols-[minmax(0,1fr)]",
        chosen && "bg-secondary/50",
        highlighted && "shadow-[inset_3px_0_0_var(--color-highlight)]",
      )}
    >
      {children}
    </li>
  );
}

/** The date over a row reached on another date than the row before it. */
export function StopRowDate({ children }: { children: string }) {
  return (
    <p className="col-span-full pt-1 text-2xs font-semibold tracking-wider text-primary uppercase @md:text-xs">
      {children}
    </p>
  );
}

/** The row's time, with the stop's own clock under it when that reads differently. */
export function StopTimes({ children }: { children: ReactNode }) {
  return <span className="flex flex-col font-mono tabular-nums">{children}</span>;
}

export function StopTime({ children }: { children: string }) {
  return <span className="text-sm font-semibold">{children}</span>;
}

/** The start's time for a stop in another zone, on a line of its own under the place: a
 * warning, so the stop's own time isn't read as the start's. */
export function StopOtherZone({ children }: { children: string }) {
  return (
    <span className="flex basis-full items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
      <Globe aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

export function StopPlace({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">{children}</span>;
}

/** The stop's name, which opens its forecast in a dialog: padded to 32 px tall to be easier to
 * tap, the padding taken back by as much margin so the row doesn't move. */
export function TownButton({
  label,
  onOpen,
  children,
}: {
  label: string;
  onOpen: (button: HTMLButtonElement) => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(event.currentTarget)}
      className="-my-1.5 truncate rounded-sm py-1.5 text-left text-sm font-medium underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 hover:decoration-solid focus-visible:decoration-solid"
    >
      {children}
    </button>
  );
}

export function StopCountry({ children }: { children: string }) {
  return <span className="truncate text-xs text-muted-foreground">{children}</span>;
}

export function StopKm({ children }: { children: string }) {
  return <span className="font-mono text-xs text-muted-foreground tabular-nums">{children}</span>;
}

/** A stop's km and height, kept on one line, so a wrap never starts a line with the dot; a card
 * too narrow for both, as at a large font, wraps them without it. */
export function StopFigures({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-baseline gap-x-2 whitespace-nowrap @max-[16rem]:flex-wrap">
      {children}
    </span>
  );
}

/** A stop's height, after its km; its visible text abbreviated, `label` read out in full. */
export function StopAltitude({ label, children }: { label: string; children: string }) {
  return (
    <span className="font-mono text-xs text-muted-foreground tabular-nums before:content-['·_'] @max-[16rem]:before:content-none">
      <span aria-hidden="true">{children}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function StopWeather({ children }: { children: ReactNode }) {
  return (
    <span className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs @max-[16rem]:col-start-1 @xl:col-start-3">
      {children}
    </span>
  );
}

export function StopCondition({ children }: { children: string }) {
  return <span className="text-muted-foreground @xl:min-w-24">{children}</span>;
}

export function WeatherFigure({ children }: { children: string }) {
  return <span className="font-mono tabular-nums">{children}</span>;
}

/** The weather ticked to watch for that a stop brings, in words. */
export function StopHighlight({ lead, children }: { lead: string; children: string }) {
  return (
    <span
      data-highlight
      className="col-start-2 flex items-center gap-1 text-xs font-medium text-highlight @max-[16rem]:col-start-1 @xl:col-start-3"
    >
      <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">{lead}</span>
      {children}
    </span>
  );
}

export function StopNote({ children }: { children: string }) {
  return (
    <span className="col-start-2 text-xs text-muted-foreground italic @max-[16rem]:col-start-1 @xl:col-start-3">
      {children}
    </span>
  );
}

export function NightNotes({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-card px-3 py-2.5 text-xs ring-1 ring-foreground/10 sm:px-4">
      {children}
    </div>
  );
}

export function NightNote({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-2">{children}</div>;
}

export function NightNoteText({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

/** Spends the night at a row's stop, a moon alone until pressed; a second press drops it. */
export function NightButton({
  ref,
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  children: string | null;
}) {
  return (
    <Button
      ref={ref}
      type="button"
      size={children ? "xs" : "icon-xs"}
      variant={pressed ? "secondary" : "ghost"}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Moon aria-hidden="true" />
      {children}
    </Button>
  );
}

export function RemoveNightButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button type="button" size="xs" variant="ghost" aria-label={label} onClick={onClick}>
      {children}
    </Button>
  );
}

export function NightSearch({ children }: { children: ReactNode }) {
  return <div className="max-w-sm px-1">{children}</div>;
}

export function StopsNote({ children }: { children: string }) {
  return <p className="px-1 text-xs text-muted-foreground">{children}</p>;
}

export function TownsCredit({ children }: { children: ReactNode }) {
  return <p className="px-1 text-xs text-muted-foreground">{children}</p>;
}

export function TownsSourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-4 hover:text-foreground"
    >
      {children}
    </a>
  );
}
