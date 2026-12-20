import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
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

export function StopsDays({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

/** A day of driving as a card of its own; `label` names it, null for a trip of one day. */
export function DaySection({ label, children }: { label: string | null; children: ReactNode }) {
  return (
    <section
      aria-label={label ?? undefined}
      className="flex flex-col divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
    >
      {children}
    </section>
  );
}

export function DayHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 bg-secondary/30 px-3 py-2.5 sm:px-4">{children}</div>
  );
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

/** Where the day ends, under its last stop. */
export function DayNight({ children }: { children: string }) {
  return <p className="px-3 py-2 text-xs font-medium text-primary sm:px-4">{children}</p>;
}

export function Stops({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ol aria-label={label} className="divide-y empty:hidden">
      {children}
    </ol>
  );
}

/** A row of the stop list; without a departure there is no time column. */
export function StopItem({
  chosen,
  timed,
  children,
}: {
  chosen: boolean;
  timed: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "grid items-center gap-x-3 gap-y-1.5 px-3 py-2.5 sm:px-4",
        timed
          ? "grid-cols-[3.5rem_minmax(0,1fr)] sm:grid-cols-[4rem_minmax(0,14rem)_minmax(0,1fr)]"
          : "grid-cols-[minmax(0,1fr)]",
        chosen && "bg-secondary/50",
      )}
    >
      {children}
    </li>
  );
}

/** The date over a row reached on another date than the row before it. */
export function StopRowDate({ children }: { children: string }) {
  return (
    <p className="col-span-full pt-1 text-[10px] font-semibold tracking-wider text-primary uppercase sm:text-xs">
      {children}
    </p>
  );
}

export function StopTime({ children }: { children: string }) {
  return <span className="font-mono text-sm font-semibold tabular-nums">{children}</span>;
}

export function StopPlace({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">{children}</span>;
}

export function StopName({ children }: { children: string }) {
  return <span className="truncate text-sm font-medium">{children}</span>;
}

export function StopCountry({ children }: { children: string }) {
  return <span className="truncate text-xs text-muted-foreground">{children}</span>;
}

export function StopKm({ children }: { children: string }) {
  return <span className="font-mono text-xs text-muted-foreground tabular-nums">{children}</span>;
}

export function StopWeather({ children }: { children: ReactNode }) {
  return (
    <span className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:col-start-3">
      {children}
    </span>
  );
}

export function StopCondition({ children }: { children: string }) {
  return <span className="text-muted-foreground sm:min-w-24">{children}</span>;
}

export function WeatherFigure({ children }: { children: string }) {
  return <span className="font-mono tabular-nums">{children}</span>;
}

export function StopNote({ children }: { children: string }) {
  return (
    <span className="col-start-2 text-xs text-muted-foreground italic sm:col-start-3">
      {children}
    </span>
  );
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
