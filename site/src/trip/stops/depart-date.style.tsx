import type { ChangeEvent, FocusEvent, MouseEvent, ReactNode } from "react";
import { cn } from "@/shared/utils";

export function DepartDateRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 text-sm">{children}</div>
  );
}

export function DepartDateLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="text-muted-foreground">
      {children}
    </label>
  );
}

/** The departure's date, described by the hint `hintId` names. */
export function DepartDateInput({
  id,
  value,
  min,
  max,
  hintId,
  onChange,
  onBlur,
  onFocus,
  onClick,
}: {
  id: string;
  value: string;
  min: string;
  max: string;
  hintId: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  onFocus: (event: FocusEvent<HTMLInputElement>) => void;
  onClick: (event: MouseEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      id={id}
      type="date"
      required
      aria-describedby={hintId}
      value={value}
      min={min}
      max={max}
      onChange={onChange}
      onBlur={onBlur}
      onFocus={onFocus}
      onClick={onClick}
      className="h-8 max-w-full min-w-0 rounded-md bg-background px-2 font-mono text-sm tabular-nums ring-1 ring-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
}

/** A live region: rendered empty with the input, so a screen reader announces why a date was
 * put back as it appears. */
export function DepartDateHint({ id, children }: { id: string; children: string | null }) {
  return (
    <span
      id={id}
      role="status"
      className={cn("text-destructive", children ? "basis-full text-xs" : "sr-only")}
    >
      {children}
    </span>
  );
}
