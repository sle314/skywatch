import type { ChangeEvent, KeyboardEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";

/** Wraps under the hours' legend on a phone, the error and status on lines of their own. */
export function TravelDaysRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 text-sm">{children}</div>;
}

export function TravelDaysLead({ children }: { children: string }) {
  return <span className="text-muted-foreground">{children}</span>;
}

/** The days to travel for; `errorId` names the error shown for it, if any. */
export function TravelDaysInput({
  label,
  value,
  errorId,
  onChange,
  onKeyDown,
}: {
  label: string;
  value: string;
  errorId: string | null;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      aria-invalid={errorId !== null}
      aria-describedby={errorId ?? undefined}
      value={value}
      onChange={onChange}
      onKeyDown={onKeyDown}
      className="h-8 w-14 rounded-lg bg-secondary px-3 font-mono text-sm tabular-nums focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:ring-2 aria-invalid:ring-destructive/50"
    />
  );
}

export function SpreadButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}

/** Why the days typed weren't spread over, announced as it appears. */
export function TravelDaysError({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} role="alert" className="basis-full text-xs text-destructive">
      {children}
    </span>
  );
}

/** Always on the page, and in the accessibility tree while empty, so a screen reader hears
 * what a spread came to as it changes. */
export function TravelDaysStatus({ children }: { children: string | null }) {
  return (
    <p role="status" className="basis-full text-xs text-muted-foreground empty:sr-only">
      {children}
    </p>
  );
}
