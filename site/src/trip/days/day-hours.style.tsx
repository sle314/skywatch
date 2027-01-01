import type { ChangeEvent, KeyboardEvent, ReactNode, Ref } from "react";

export function DayHoursRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5 text-xs">{children}</div>;
}

/** A day's hours; `errorId` names the error shown for it, if any. */
export function DayHoursInput({
  ref,
  label,
  value,
  placeholder,
  errorId,
  onFocus,
  onChange,
  onBlur,
  onKeyDown,
}: {
  ref?: Ref<HTMLInputElement>;
  label: string;
  value: string;
  placeholder: string;
  errorId: string | null;
  onFocus: () => void;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      aria-invalid={errorId !== null}
      aria-describedby={errorId ?? undefined}
      value={value}
      placeholder={placeholder}
      onFocus={onFocus}
      onChange={onChange}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className="h-7 w-14 rounded-md bg-background px-1.5 font-mono text-xs tabular-nums ring-1 ring-foreground/10 placeholder:font-sans placeholder:text-2xs placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:ring-2 aria-invalid:ring-destructive/50"
    />
  );
}

export function DayHoursUnit({ children }: { children: string }) {
  return <span className="text-muted-foreground">{children}</span>;
}

export function DayHoursFixed({ children }: { children: ReactNode }) {
  return <span className="text-xs text-muted-foreground tabular-nums">{children}</span>;
}

/** Last in the header's row and a line of its own, so the times beside the hours stay put while
 * someone types. */
export function DayHoursError({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} className="order-last basis-full text-xs text-destructive">
      {children}
    </span>
  );
}
