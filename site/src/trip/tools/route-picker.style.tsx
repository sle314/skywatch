import { Clock, Ruler } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Skeleton } from "@/layout/page-frame.style";
import { cn } from "@/shared/utils";

/** Grows to the row's width, so its notes span it and its chips leave the tools beside them.
 * Focusable from code only, to take the focus when the control holding it leaves with the routes. */
export function PickerSection({
  ref,
  labelledBy,
  children,
}: {
  ref: Ref<HTMLElement>;
  labelledBy: string;
  children: ReactNode;
}) {
  return (
    <section
      ref={ref}
      aria-labelledby={labelledBy}
      tabIndex={-1}
      className="flex min-w-0 grow basis-md flex-col gap-3"
    >
      {children}
    </section>
  );
}

/** Names the routes for assistive technology; the chips speak for themselves on screen. */
export function PickerTitle({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="sr-only">
      {children}
    </h2>
  );
}

export function EmptyNote({ children }: { children: string }) {
  return (
    <p className="rounded-xl bg-card p-6 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
      {children}
    </p>
  );
}

/** Two cards standing in for the routes on their way, the size the routes' own take, with what
 * is happening under them. */
export function PickerSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <div aria-hidden="true" className="flex flex-col gap-3 sm:flex-row *:w-full sm:*:w-72">
        <Skeleton size="card" />
        <Skeleton size="card" />
      </div>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export function ErrorNote({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 rounded-xl bg-card p-6 text-center ring-1 ring-foreground/10"
    >
      <p className="text-sm text-destructive">{message}</p>
      {children}
    </div>
  );
}

export function RouteCards({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {children}
    </ul>
  );
}

export function RouteCard({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <li className="w-full min-w-0 sm:w-72">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={cn(
          "flex size-full flex-col gap-0.5 rounded-lg bg-card px-3 py-2 text-left ring-1 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
          selected ? "ring-2 ring-primary" : "ring-foreground/10 hover:bg-secondary/60",
        )}
      >
        {children}
      </button>
    </li>
  );
}

/** The chip's first line: its name, distance and driving time. */
export function CardHead({ children }: { children: ReactNode }) {
  return <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">{children}</span>;
}

/** The chip's second line, cut short with an ellipsis; the whole text stays in its name, and
 * each part's in its tooltip. */
export function CardDetails({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 gap-2 truncate text-xs">{children}</span>;
}

export function CardName({ children }: { children: string }) {
  return <span className="text-sm font-semibold">{children}</span>;
}

export function CardFacts({ distance, duration }: { distance: string; duration: string }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium tabular-nums">
      <span className="inline-flex items-center gap-1">
        <Ruler aria-hidden="true" className="size-3.5 text-muted-foreground" />
        {distance}
      </span>
      <span className="inline-flex items-center gap-1">
        <Clock aria-hidden="true" className="size-3.5 text-muted-foreground" />
        {duration}
      </span>
    </span>
  );
}

export function CardRoads({ children }: { children: string }) {
  return (
    <span title={children} className="max-w-3/5 shrink-0 truncate font-medium text-primary">
      {children}
    </span>
  );
}

export function CardCountries({ children }: { children: string }) {
  return (
    <span title={children} className="min-w-0 truncate text-muted-foreground">
      {children}
    </span>
  );
}
