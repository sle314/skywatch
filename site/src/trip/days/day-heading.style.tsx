import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { HighlightIcon } from "@/weather/highlight-icon.style";
import type { Highlight } from "@/weather/highlights";

/** A day's heading, route and figures. */
export function DayHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 bg-secondary/30 px-3 py-2.5 @md:px-4">{children}</div>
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

export function DayTitle({ level, children }: { level: 3 | 4; children: string }) {
  const Heading = level === 3 ? "h3" : "h4";
  return (
    <Heading className="text-xs font-semibold tracking-wider text-primary uppercase">
      {children}
    </Heading>
  );
}

export function DayRoute({ children }: { children: string }) {
  return <p className="text-sm font-medium text-pretty">{children}</p>;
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
