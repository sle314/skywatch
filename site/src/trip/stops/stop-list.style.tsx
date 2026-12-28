import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";
import { HighlightIcon } from "@/weather/highlight-icon.style";
import type { Highlight } from "@/weather/highlights";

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

/** What changes how the list shows, under its heading. */
export function StopsTools({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1">{children}</div>;
}

export function StopsTitle({ children }: { children: string }) {
  return <h2 className="text-sm font-semibold tracking-tight">{children}</h2>;
}

export function StopsSummary({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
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
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-0.5">{children}</div>;
}

/** A day's heading, with room for its buttons beside it on every day, so the days' rows start
 * level side by side whether or not their header has them. */
export function DayTitleRow({ children }: { children: ReactNode }) {
  return <div className="flex min-h-6 items-center justify-between gap-2">{children}</div>;
}

/** The buttons at the end of a day's heading, side by side. */
export function DayTitleActions({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-1">{children}</div>;
}

/** The end of a one-day trip's figures, pushed to the right, wrapping under them when narrow. */
export function DayFactsEnd({ children }: { children: ReactNode }) {
  return <div className="ms-auto">{children}</div>;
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
  return <p className="text-xs text-muted-foreground tabular-nums">{children}</p>;
}

export function DayWarning({ children }: { children: string }) {
  return <p className="text-xs font-medium text-destructive">{children}</p>;
}

/** How many of the day's stops bring each kind of weather watched for, as each kind's icon and
 * count, with `until` where the forecast ends; read out as `label`, which says it all in words. */
export function DayHighlight({
  label,
  kinds,
  until,
}: {
  label: string;
  kinds: readonly { type: Highlight; count: number }[];
  until: string | null;
}) {
  return (
    <p title={label} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
      <span className="sr-only">{label}</span>
      {kinds.map(({ type, count }) => (
        <span key={type} aria-hidden="true" className="flex items-center gap-1 text-highlight">
          <HighlightIcon type={type} found />
          <span className="font-mono tabular-nums">{count}</span>
        </span>
      ))}
      {until && (
        <span aria-hidden="true" className="font-normal text-muted-foreground">
          {until}
        </span>
      )}
    </p>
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

/** Joins a day to the one before; refused (`refusedId` naming why) as `aria-disabled`, so it
 * stays focusable and the reason is read out with it. */
export function JoinDayButton({
  label,
  refusedId,
  onClick,
  children,
}: {
  label: string;
  refusedId: string | null;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      type="button"
      size="xs"
      variant="outline"
      aria-label={label}
      aria-disabled={refusedId !== null}
      aria-describedby={refusedId ?? undefined}
      onClick={onClick}
      className="aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
    >
      {children}
    </Button>
  );
}

/** Why a day can't join the one before, under its heading. */
export function JoinDayRefused({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="text-xs text-muted-foreground">
      {children}
    </p>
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
