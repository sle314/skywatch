import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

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
export function StopsDays({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid items-start gap-3 @xl:grid-cols-2 @xl:gap-4 @4xl:grid-cols-3 @6xl:grid-cols-4">
        {children}
      </div>
    </div>
  );
}

/** A day of driving as a card of its own, named by `label`. */
export function DaySection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="@container flex min-w-0 flex-col divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
    >
      {children}
    </section>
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
