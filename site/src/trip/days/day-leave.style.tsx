import type { ChangeEvent, KeyboardEvent, ReactNode } from "react";
import { cn } from "@/shared/utils";

export function DayLeaveRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5 text-xs">{children}</div>;
}

export function DayLeaveLabel({ children }: { children: string }) {
  return <span className="text-muted-foreground">{children}</span>;
}

/** A day's leaving time, described by the hint `hintId` names. */
export function DayLeaveInput({
  label,
  value,
  hintId,
  onFocus,
  onChange,
  onBlur,
  onKeyDown,
}: {
  label: string;
  value: string;
  hintId: string;
  onFocus: () => void;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      type="time"
      aria-label={label}
      aria-describedby={hintId}
      value={value}
      onFocus={onFocus}
      onChange={onChange}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className="h-7 rounded-md bg-background px-2 font-mono text-xs tabular-nums ring-1 ring-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
}

/** A live region: render it, empty, with the input, so a screen reader announces why a time was
 * put back as it appears. */
export function DayLeaveHint({ id, children }: { id: string; children: string | null }) {
  return (
    <span
      id={id}
      role="status"
      className={cn("text-destructive", children ? "basis-full" : "sr-only")}
    >
      {children}
    </span>
  );
}
